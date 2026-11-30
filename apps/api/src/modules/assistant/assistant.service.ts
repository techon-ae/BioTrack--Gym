import { randomUUID } from "node:crypto";
import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { assistant_answers, assistant_usage, organizations, and, eq, errorText, sql } from "@biometric/db";
import {
  localDateOf,
  weekdayOf,
  type AssistantAction,
  type AssistantAnswer,
  type AssistantEvent,
  type AssistantStatus,
  type AssistantTurn,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { pickActions, takePageTags, withoutButtonNames } from "./actions";
import { appGuide, guidePage } from "./app-guide";
import { AssistantToolsService } from "./assistant-tools.service";
import { GeminiClient, ModelBusyError, ModelTooSlowError, type Content } from "./gemini.client";
import { buildSystemPrompt } from "./system-prompt";

/** Most times the model may look something up before it has to answer. */
const MAX_ROUNDS = 5;
/** Time for a whole question, all rounds together: the web server gives up after 60 seconds. */
const ANSWER_BUDGET_MS = 50_000;
/** With less time than this left, no more lookups: the model answers from what it has. */
const WRAP_UP_MS = 15_000;
const DEFAULT_DAILY_LIMIT = 50;
const NO_ANSWER = "I could not answer that. Try asking in another way.";

/** What came out of talking with the model. */
/** The person's side of one question while it runs. */
export interface Listener {
  send: (event: AssistantEvent) => void;
  /** Aborted when they stop waiting. */
  signal: AbortSignal;
}

interface Conversation {
  /** Empty when the model gave no answer. */
  answer: string;
  actions: AssistantAction[];
  /** Names of the lookups that gave a result. */
  lookups: string[];
  model: string;
  rounds: number;
}

/** A read-only chat: the model asks for lookups, the app runs them with the asker's own access. */
@Injectable()
export class AssistantService {
  private readonly log = new Logger(AssistantService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly gemini: GeminiClient,
    private readonly tools: AssistantToolsService,
    private readonly config: ConfigService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  private async organization(organizationId: string) {
    const [org] = await this.db
      .select({ name: organizations.name, enabled: organizations.assistant_enabled, timeZone: organizations.default_timezone })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    return org;
  }

  async status(organizationId: string): Promise<AssistantStatus> {
    const org = await this.organization(organizationId);
    return { available: this.gemini.isConfigured(), enabled: org?.enabled ?? false };
  }

  async ask(user: UserResponseDto, question: string, history: AssistantTurn[], listener: Listener): Promise<AssistantAnswer> {
    const organizationId = user.organizationId!;
    const org = await this.organization(organizationId);
    if (!org?.enabled) throw new ForbiddenException("The assistant is switched off for your company.");
    if (!this.gemini.isConfigured()) throw new BadRequestException("The assistant is not set up on this server.");
    const today = localDateOf(new Date(), org.timeZone || "Asia/Dubai");
    const remainingToday = await this.count(organizationId, user.id, today);

    // Counted first, so questions sent together cannot pass the limit. Given back only when the model
    // never worked on it (busy, unreachable, set up wrongly): anything else costs money and counts, and
    // so does a question the person stopped.
    const progress = { replied: false };
    try {
      const talk = await this.converse(user, org.name, today, question, history, progress, listener);
      const answerId = await this.record(organizationId, user.id, talk);
      return { answerId, answer: talk.answer || NO_ANSWER, actions: talk.actions, remainingToday };
    } catch (err) {
      const charged = progress.replied || listener.signal.aborted || err instanceof ModelTooSlowError;
      if (!charged) await this.giveBack(user.id, today);
      throw err;
    }
  }

  /** Keeps how the answer was reached (never what was asked or said) so it can be rated. */
  private async record(organizationId: string, userId: string, talk: Conversation): Promise<string> {
    const id = randomUUID();
    try {
      await this.db.insert(assistant_answers).values({
        id,
        organization_id: organizationId,
        user_id: userId,
        model: talk.model.slice(0, 64),
        rounds: talk.rounds,
        lookups: talk.lookups,
      });
    } catch (err) {
      // The answer is worth more than its record.
      this.log.warn(`Could not record an assistant answer: ${errorText(err)}`);
    }
    return id;
  }

  /** The person's own verdict on one of their answers. */
  async rate(user: UserResponseDto, answerId: string, helpful: boolean): Promise<void> {
    const rated = await this.db
      .update(assistant_answers)
      .set({ helpful })
      .where(
        and(
          eq(assistant_answers.id, answerId),
          eq(assistant_answers.organization_id, user.organizationId!),
          eq(assistant_answers.user_id, user.id)
        )
      )
      .returning({ id: assistant_answers.id });
    if (!rated.length) throw new NotFoundException("That answer was not found.");
  }

  /** Talks with the model until it answers. */
  private async converse(
    user: UserResponseDto,
    company: string,
    today: string,
    question: string,
    history: AssistantTurn[],
    progress: { replied: boolean },
    { send, signal }: Listener
  ): Promise<Conversation> {
    const functions = this.tools.declarationsFor(user);
    const system = buildSystemPrompt({
      company,
      role: user.customRoleName ?? user.role,
      today,
      weekday: weekdayOf(today),
      hasLookups: functions.length > 0,
      guide: appGuide(user),
    });
    // The conversation must start with the person's side.
    const earlier = history.slice(history.findIndex((t) => t.role === "user"));
    const contents: Content[] = [
      ...(history.some((t) => t.role === "user") ? earlier : []).map((t) => ({
        role: t.role === "user" ? ("user" as const) : ("model" as const),
        parts: [{ text: t.text }],
      })),
      { role: "user", parts: [{ text: question }] },
    ];

    // One model answers the whole question: lookups and their signatures are not moved between models.
    const models = this.gemini.models();
    let model = models[0];
    const deadline = Date.now() + ANSWER_BUDGET_MS;
    const actions: AssistantAction[] = [];
    const lookups: string[] = [];
    let rounds = 0;
    const done = (answer: string): Conversation => {
      const { text, pages } = takePageTags(answer);
      // A page the model names becomes a button only when this person has something to do there.
      const named = pages.flatMap((to) => {
        const page = guidePage(user, to);
        return page ? [{ kind: "page" as const, ...page }] : [];
      });
      const buttons = pickActions([...actions, ...named]);
      return { answer: withoutButtonNames(text, buttons), actions: buttons, lookups, model, rounds };
    };
    // The round after the last lookup is for the answer alone.
    for (let round = 0; round <= MAX_ROUNDS; round++) {
      const left = deadline - Date.now();
      if (left <= 0) throw new ModelTooSlowError();
      const lastRound = round === MAX_ROUNDS || (round > 0 && left < WRAP_UP_MS);
      let wrote = false;
      const next = () =>
        this.gemini.generate(model, system, contents, functions, {
          timeoutMs: deadline - Date.now(),
          allowCalls: !lastRound,
          signal,
          onStart: () => {
            progress.replied = true;
          },
          onText: (text) => {
            wrote = true;
            send({ type: "delta", text });
          },
        });
      let reply: Content | null;
      try {
        reply = await next();
      } catch (err) {
        const spare = models[models.indexOf(model) + 1];
        if (!(err instanceof ModelBusyError) || round > 0 || !spare) throw err;
        model = spare;
        reply = await next();
      }
      rounds = round + 1;
      if (!reply) break;
      const calls = reply.parts.flatMap((p) => (p.functionCall ? [p.functionCall] : []));
      if (calls.length === 0) {
        const answer = reply.parts
          .filter((p) => !p.thought && typeof p.text === "string")
          .map((p) => p.text)
          .join("")
          .trim();
        return done(answer);
      }
      // Text written before asking for a lookup was not the answer.
      if (wrote) send({ type: "reset" });
      if (lastRound) break;
      for (const label of new Set(calls.map((c) => this.tools.labelOf(c.name)))) send({ type: "status", text: label });
      // The model's message goes back exactly as it came, then one result for each lookup it asked for.
      contents.push(reply);
      const results = await Promise.all(calls.map((c) => this.tools.run(user, c.name, c.args ?? {})));
      results.forEach((r, i) => {
        if ("result" in r.response) lookups.push(calls[i].name);
        if (r.action) actions.push(r.action);
      });
      contents.push({
        role: "user",
        parts: calls.map((c, i) => ({
          functionResponse: { ...(c.id ? { id: c.id } : {}), name: c.name, response: results[i].response },
        })),
      });
    }
    return done("");
  }

  /** Takes back the count of a question the model never worked on. Never hides the first problem. */
  private async giveBack(userId: string, day: string): Promise<void> {
    try {
      await this.db
        .update(assistant_usage)
        .set({ questions: sql`greatest(${assistant_usage.questions} - 1, 0)` })
        .where(and(eq(assistant_usage.user_id, userId), eq(assistant_usage.day, day)));
    } catch (err) {
      this.log.warn(`Could not give back an assistant question: ${errorText(err)}`);
    }
  }

  /** Counts this question; refuses once the person's daily number is used up. Returns what is left. */
  private async count(organizationId: string, userId: string, day: string): Promise<number> {
    const limit = Number(this.config.get<string>("ASSISTANT_DAILY_LIMIT") || DEFAULT_DAILY_LIMIT) || DEFAULT_DAILY_LIMIT;
    const [row] = await this.db
      .insert(assistant_usage)
      .values({ organization_id: organizationId, user_id: userId, day })
      .onConflictDoUpdate({
        target: [assistant_usage.user_id, assistant_usage.day],
        set: { questions: sql`${assistant_usage.questions} + 1` },
        setWhere: sql`${assistant_usage.questions} < ${limit}`,
      })
      .returning({ questions: assistant_usage.questions });
    if (!row) {
      throw new HttpException(`You have asked ${limit} questions today, which is the most allowed. Try again tomorrow.`, HttpStatus.TOO_MANY_REQUESTS);
    }
    return Math.max(0, limit - row.questions);
  }
}
