import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

// Google Gemini over plain HTTPS (streamGenerateContent with function calling). The server's key is sent
// in a header, never in the address, and nothing here is stored.

const DEFAULT_MODEL = "gemini-4-hydrogen";
const DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_BASE = "https://generativelanguage.googleapis.com/v1beta";

/** The question ran out of time. The model was still working, so it still counts. */
export class ModelTooSlowError extends ServiceUnavailableException {
  constructor() {
    super("The assistant took too long. Try again, or ask a smaller question.");
  }
}

export interface GenerateOptions {
  /** Time left for this call, in milliseconds. */
  timeoutMs: number;
  /** False on the last round: the model has to answer from what it already looked up. */
  allowCalls: boolean;
  /** Aborted when the person stops waiting. */
  signal: AbortSignal;
  /** The model has started on this message: from now on it costs money. */
  onStart: () => void;
  /** More of the message's text, as it is written. Nothing is passed on once a lookup is asked for. */
  onText: (text: string) => void;
}

export interface FunctionDeclaration {
  name: string;
  description: string;
  parameters?: { type: "object"; properties: Record<string, unknown>; required?: string[] };
}

/** One piece of a message. Parts from the model are sent back exactly as received (thought signatures). */
export interface Part {
  text?: string;
  thought?: boolean;
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
  [other: string]: unknown;
}

export interface Content {
  role: "user" | "model";
  parts: Part[];
}

/** The model was overloaded or rate limited: another model may still answer. */
export class ModelBusyError extends ServiceUnavailableException {}

interface GenerateResponse {
  candidates?: { content?: Content; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { code?: number; message?: string };
}

const NO_REACH = "The assistant could not be reached. Try again in a moment.";
const NO_ANSWER_NOW = "The assistant could not answer. Try again in a moment.";

@Injectable()
export class GeminiClient {
  private readonly log = new Logger(GeminiClient.name);

  constructor(private readonly config: ConfigService) {}

  private key(): string | null {
    return this.config.get<string>("GEMINI_API_KEY")?.trim() || null;
  }

  isConfigured(): boolean {
    return this.key() !== null;
  }

  /** The models to try, best first. GEMINI_FALLBACK_MODEL="none" turns the second one off. */
  models(): string[] {
    const main = this.config.get<string>("GEMINI_MODEL")?.trim() || DEFAULT_MODEL;
    const spare = this.config.get<string>("GEMINI_FALLBACK_MODEL")?.trim() || DEFAULT_FALLBACK_MODEL;
    return spare === "none" || spare === main ? [main] : [main, spare];
  }

  /**
   * The model's next message, or null when it declined to answer. The parts are collected exactly as
   * they arrive (thought signatures stay on their parts), so the message can be sent back.
   */
  async generate(
    model: string,
    system: string,
    contents: Content[],
    functions: FunctionDeclaration[],
    { timeoutMs, allowCalls, signal, onStart, onText }: GenerateOptions
  ): Promise<Content | null> {
    const key = this.key();
    if (!key) throw new ServiceUnavailableException("The assistant is not set up on this server.");
    const base = this.config.get<string>("GEMINI_API_BASE")?.trim().replace(/\/+$/, "") || DEFAULT_BASE;

    const response = await this.reach(
      fetch(`${base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          ...(functions.length ? { tools: [{ functionDeclarations: functions }] } : {}),
          ...(functions.length && !allowCalls ? { toolConfig: { functionCallingConfig: { mode: "NONE" } } } : {}),
        }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(Math.max(1, timeoutMs))]),
      })
    );

    if (!response.ok) {
      // The reason is for the server's log; people only learn whether trying again can help.
      const detail = (await response.text().catch(() => "")).slice(0, 500);
      this.log.warn(`Gemini answered ${response.status} for model ${model}: ${detail}`);
      if (response.status === 429 || response.status === 503) {
        throw new ModelBusyError(response.status === 429 ? "The assistant is busy. Try again in a minute." : NO_ANSWER_NOW);
      }
      throw new ServiceUnavailableException(
        response.status >= 500 ? NO_ANSWER_NOW : "The assistant is not set up correctly on this server. Tell your administrator."
      );
    }

    const parts: Part[] = [];
    let ended: string | undefined;
    let asksLookup = false;
    for await (const chunk of this.chunks(response)) {
      if (chunk.error) {
        this.log.warn(`Gemini stopped with an error for model ${model}: ${chunk.error.code} ${chunk.error.message ?? ""}`);
        throw new ServiceUnavailableException(NO_ANSWER_NOW);
      }
      const candidate = chunk.candidates?.[0];
      ended = candidate?.finishReason ?? chunk.promptFeedback?.blockReason ?? ended;
      for (const part of candidate?.content?.parts ?? []) {
        if (parts.length === 0) onStart();
        parts.push(part);
        asksLookup ||= Boolean(part.functionCall);
        if (!asksLookup && !part.thought && part.text) onText(part.text);
      }
    }
    // A stream that just stops, with no reason, was cut off on the way.
    if (!ended) throw new ServiceUnavailableException(NO_ANSWER_NOW);
    if (!parts.length) {
      this.log.warn(`Gemini gave no content (${ended})`);
      return null;
    }
    return { role: "model", parts };
  }

  /** The messages of a server-sent event stream, one per "data:" line. */
  private async *chunks(response: Response): AsyncGenerator<GenerateResponse> {
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let rest = "";
    try {
      for (;;) {
        const { done, value } = await this.reach(reader.read());
        rest += done ? "\n" : decoder.decode(value, { stream: true });
        const lines = rest.split("\n");
        rest = lines.pop()!;
        for (const line of lines) {
          if (line.startsWith("data:")) yield JSON.parse(line.slice(5)) as GenerateResponse;
        }
        if (done) return;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  }

  /** A network step; running out of time and not getting through are told apart. */
  private async reach<T>(step: Promise<T>): Promise<T> {
    try {
      return await step;
    } catch (err) {
      this.log.warn(`Gemini could not be reached: ${err instanceof Error ? err.message : String(err)}`);
      if (err instanceof Error && err.name === "TimeoutError") throw new ModelTooSlowError();
      throw new ServiceUnavailableException(NO_REACH);
    }
  }
}
