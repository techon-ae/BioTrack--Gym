/** The AI assistant: a read-only chat about the data a person may already see. */

export const ASSISTANT_QUESTION_MAX = 1000;
/** Earlier messages sent with a question, so "and yesterday?" makes sense. */
export const ASSISTANT_HISTORY_MAX = 12;
export const ASSISTANT_TURN_MAX = 4000;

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

export interface AssistantAnswer {
  answer: string;
  /** Questions this person can still ask today. */
  remainingToday: number;
}
