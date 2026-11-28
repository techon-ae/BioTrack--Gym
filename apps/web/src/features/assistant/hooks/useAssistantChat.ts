import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ASSISTANT_HISTORY_MAX, ASSISTANT_TURN_MAX, type AssistantTurn } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { assistantApi } from "../services/assistant.service";

export const useAssistantStatus = () =>
  useQuery({ queryKey: ["assistant", "status"], queryFn: assistantApi.status, staleTime: 5 * 60_000 });

/** One chat, kept only while the page is open: nothing is saved anywhere. */
export function useAssistantChat() {
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);

  const ask = useMutation({
    mutationFn: ({ question, history }: { question: string; history: AssistantTurn[] }) => assistantApi.ask(question, history),
    onSuccess: (data, { question }) => {
      setTurns((t) => [...t, { role: "user", text: question }, { role: "assistant", text: data.answer }]);
      setRemaining(data.remainingToday);
    },
    onError: (err) => setProblem(errorMessage(err, "The assistant could not answer.")),
  });

  return {
    turns,
    problem,
    remaining,
    /** The question on its way, shown while waiting. */
    waitingFor: ask.isPending ? ask.variables.question : null,
    send: (question: string) => {
      if (ask.isPending) return;
      setProblem(null);
      const history = turns.slice(-ASSISTANT_HISTORY_MAX).map((t) => ({ ...t, text: t.text.slice(0, ASSISTANT_TURN_MAX) }));
      ask.mutate({ question, history });
    },
    clear: () => {
      setTurns([]);
      setProblem(null);
      ask.reset();
    },
  };
}
