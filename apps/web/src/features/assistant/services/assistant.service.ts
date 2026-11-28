import type { AssistantAnswer, AssistantStatus, AssistantTurn } from "@biometric/shared";
import { apiClient } from "@/lib/api-client";

export const assistantApi = {
  status: () => apiClient<AssistantStatus>("/assistant/status"),
  ask: (question: string, history: AssistantTurn[]) =>
    apiClient<AssistantAnswer>("/assistant/ask", { method: "POST", body: JSON.stringify({ question, history }) }),
};
