import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { assistant_usage, organizations, eq, sql } from "@biometric/db";
import { localDateOf, weekdayOf, type AssistantAnswer, type AssistantStatus, type AssistantTurn } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { AssistantToolsService } from "./assistant-tools.service";
import { GeminiClient, ModelBusyError, type Content } from "./gemini.client";
import { buildSystemPrompt } from "./system-prompt";

/** Most times the model may look something up before it has to answer. */
const MAX_ROUNDS = 5;
const DEFAULT_DAILY_LIMIT = 50;
const NO_ANSWER = "I could not answer that. Try asking in another way.";

/** A read-only chat: the model asks for lookups, the app runs them with the asker's own access. */
@Injectable()
export class AssistantService {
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

  async ask(user: UserResponseDto, question: string, history: AssistantTurn[]): Promise<AssistantAnswer> {
    const organizationId = user.organizationId!;
    const org = await this.organization(organizationId);
    if (!org?.enabled) throw new ForbiddenException("The assistant is switched off for your company.");
    if (!this.gemini.isConfigured()) throw new BadRequestException("The assistant is not set up on this server.");
    const today = localDateOf(new Date(), org.timeZone || "Asia/Dubai");
    const remainingToday = await this.count(organizationId, user.id, today);

    const functions = this.tools.declarationsFor(user);
    const system = buildSystemPrompt({
      company: org.name,
      role: user.customRoleName ?? user.role,
      today,
      weekday: weekdayOf(today),
      hasLookups: functions.length > 0,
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
    for (let round = 0; round < MAX_ROUNDS; round++) {
      let reply: Content | null;
      try {
        reply = await this.gemini.generate(model, system, contents, functions);
      } catch (err) {
        const spare = models[models.indexOf(model) + 1];
        if (!(err instanceof ModelBusyError) || round > 0 || !spare) throw err;
        model = spare;
        reply = await this.gemini.generate(model, system, contents, functions);
      }
      if (!reply) break;
      const calls = reply.parts.flatMap((p) => (p.functionCall ? [p.functionCall] : []));
      if (calls.length === 0) {
        const answer = reply.parts
          .filter((p) => !p.thought && typeof p.text === "string")
          .map((p) => p.text)
          .join("")
          .trim();
        return { answer: answer || NO_ANSWER, remainingToday };
      }
      // The model's message goes back exactly as it came, then one result for each lookup it asked for.
      contents.push(reply);
      const results = await Promise.all(calls.map((c) => this.tools.run(user, c.name, c.args ?? {})));
      contents.push({
        role: "user",
        parts: calls.map((c, i) => ({
          functionResponse: { ...(c.id ? { id: c.id } : {}), name: c.name, response: results[i] },
        })),
      });
    }
    return { answer: NO_ANSWER, remainingToday };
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
