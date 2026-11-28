import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

// Google Gemini over plain HTTPS (generateContent with function calling). The server's key is sent in a
// header, never in the address, and nothing here is stored.

const DEFAULT_MODEL = "gemini-4-hydrogen";
const DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_BASE = "https://generativelanguage.googleapis.com/v1beta";
const TIMEOUT_MS = 45_000;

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
}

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

  /** The model's next message, or null when it declined to answer. */
  async generate(model: string, system: string, contents: Content[], functions: FunctionDeclaration[]): Promise<Content | null> {
    const key = this.key();
    if (!key) throw new ServiceUnavailableException("The assistant is not set up on this server.");
    const base = this.config.get<string>("GEMINI_API_BASE")?.trim().replace(/\/+$/, "") || DEFAULT_BASE;

    let response: Response;
    try {
      response = await fetch(`${base}/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          ...(functions.length ? { tools: [{ functionDeclarations: functions }] } : {}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      this.log.warn(`Gemini could not be reached: ${err instanceof Error ? err.message : String(err)}`);
      throw new ServiceUnavailableException("The assistant could not be reached. Try again in a moment.");
    }

    if (!response.ok) {
      // The reason is for the server's log; people only learn whether trying again can help.
      const detail = (await response.text().catch(() => "")).slice(0, 500);
      this.log.warn(`Gemini answered ${response.status} for model ${model}: ${detail}`);
      if (response.status === 429 || response.status === 503) {
        throw new ModelBusyError(response.status === 429 ? "The assistant is busy. Try again in a minute." : "The assistant could not answer. Try again in a moment.");
      }
      throw new ServiceUnavailableException(
        response.status === 429
          ? "The assistant is busy. Try again in a minute."
          : response.status >= 500
            ? "The assistant could not answer. Try again in a moment."
            : "The assistant is not set up correctly on this server. Tell your administrator."
      );
    }

    const body = (await response.json()) as GenerateResponse;
    const content = body.candidates?.[0]?.content;
    if (!content?.parts?.length) {
      this.log.warn(`Gemini gave no content (${body.promptFeedback?.blockReason ?? body.candidates?.[0]?.finishReason ?? "unknown"})`);
      return null;
    }
    return content;
  }
}
