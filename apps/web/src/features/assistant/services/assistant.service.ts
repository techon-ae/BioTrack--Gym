import type { AssistantAnswer, AssistantEvent, AssistantStatus, AssistantTurn } from "@biometric/shared";
import { apiClient, apiStream } from "@/lib/api-client";

/** What is known of an answer while it is on its way. */
export interface AnswerProgress {
  /** The text written so far. */
  text: string;
  /** What the assistant is doing, when it is looking something up. */
  status: string | null;
}

export const assistantApi = {
  status: () => apiClient<AssistantStatus>("/assistant/status"),
  ask: async (question: string, history: AssistantTurn[], signal: AbortSignal, onProgress: (p: AnswerProgress) => void) => {
    let progress: AnswerProgress = { text: "", status: null };
    // Held in an object: the events set it from inside the callback.
    const outcome: { result?: AssistantAnswer; problem?: string } = {};
    await apiStream<AssistantEvent>("/assistant/ask", { question, history }, signal, (event) => {
      if (event.type === "done") outcome.result = event.result;
      else if (event.type === "error") outcome.problem = event.message;
      else {
        progress =
          event.type === "delta"
            ? { text: progress.text + event.text, status: null }
            : event.type === "status"
              ? { ...progress, status: event.text }
              : { text: "", status: progress.status };
        onProgress(progress);
      }
    });
    if (outcome.result) return outcome.result;
    throw new Error(outcome.problem ?? "The answer was cut off. Try again.");
  },
  rate: (answerId: string, helpful: boolean) =>
    apiClient<void>(`/assistant/answers/${answerId}/feedback`, { method: "POST", body: JSON.stringify({ helpful }) }),
};
