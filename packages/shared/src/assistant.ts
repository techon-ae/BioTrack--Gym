/** The AI assistant: a read-only chat about the data a person may already see. */
import type { RequestInput } from "./requests.js";

export const ASSISTANT_QUESTION_MAX = 1000;
/** Earlier messages sent with a question, so "and yesterday?" makes sense. */
export const ASSISTANT_HISTORY_MAX = 12;
export const ASSISTANT_TURN_MAX = 4000;
/** Most buttons under one answer. */
export const ASSISTANT_ACTIONS_MAX = 3;

export interface AssistantTurn {
  role: "user" | "assistant";
  text: string;
}

export interface AssistantStatus {
  /** The server has an AI key. */
  available: boolean;
  /** This company's admin switched it on. */
  enabled: boolean;
}

/** A request form the assistant filled in for the person's own request. They check it and send it themselves. */
export type AssistantDraft = Omit<RequestInput, "employeeId" | "shiftId">;

/** A button under an answer. The app builds these from what it ran, never from the model's text. */
export type AssistantAction =
  | { kind: "page"; to: string; title: string }
  | { kind: "request"; draft: AssistantDraft; title: string };

export interface AssistantAnswer {
  /** Names this answer when the person rates it. */
  answerId: string;
  answer: string;
  actions: AssistantAction[];
  /** Questions this person can still ask today. */
  remainingToday: number;
}

/** One message of the answer stream (`POST /assistant/ask`, one JSON object per `data:` line). */
export type AssistantEvent =
  /** A lookup has started. */
  | { type: "status"; text: string }
  /** More of the answer's text. */
  | { type: "delta"; text: string }
  /** The text so far was not the answer (the model went on to look something up): drop it. */
  | { type: "reset" }
  | { type: "done"; result: AssistantAnswer }
  | { type: "error"; message: string };
