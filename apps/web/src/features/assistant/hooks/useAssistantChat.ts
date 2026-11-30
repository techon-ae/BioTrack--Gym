import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { ASSISTANT_HISTORY_MAX, ASSISTANT_TURN_MAX, type AssistantAction, type AssistantTurn } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { assistantApi, type AnswerProgress } from "../services/assistant.service";

export const useAssistantStatus = () =>
  useQuery({ queryKey: ["assistant", "status"], queryFn: assistantApi.status, staleTime: 5 * 60_000 });

/** A message as shown: an answer also carries its buttons and the person's rating. */
export interface ChatTurn extends AssistantTurn {
  answerId?: string;
  actions?: AssistantAction[];
  helpful?: boolean;
}

/** One chat, kept only while the page is open: nothing is saved anywhere. */
export function useAssistantChat() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  /** The question on its way, shown while waiting. */
  const [waitingFor, setWaitingFor] = useState<string | null>(null);
  const [progress, setProgress] = useState<AnswerProgress | null>(null);
  /** A question that got no answer, kept so it can be sent again. */
  const [failed, setFailed] = useState<{ question: string; problem: string } | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  // The request in progress. An answer whose request is no longer this one (stopped, new chat) is dropped.
  const current = useRef<AbortController | null>(null);

  const finish = () => {
    current.current = null;
    setWaitingFor(null);
    setProgress(null);
  };

  const send = async (question: string) => {
    if (current.current) return;
    const request = new AbortController();
    current.current = request;
    setFailed(null);
    setWaitingFor(question);
    const history = turns
      .slice(-ASSISTANT_HISTORY_MAX)
      .map(({ role, text }) => ({ role, text: text.slice(0, ASSISTANT_TURN_MAX) }));
    try {
      const result = await assistantApi.ask(question, history, request.signal, (p) => {
        if (current.current === request) setProgress(p);
      });
      if (current.current !== request) return;
      setTurns((t) => [
        ...t,
        { role: "user", text: question },
        { role: "assistant", text: result.answer, answerId: result.answerId, actions: result.actions },
      ]);
      setRemaining(result.remainingToday);
      finish();
    } catch (err) {
      if (current.current !== request) return;
      setFailed({ question, problem: errorMessage(err, "The assistant could not answer.") });
      finish();
    }
  };

  const abort = () => {
    current.current?.abort();
    finish();
  };

  const rate = async (answerId: string, helpful: boolean) => {
    const mark = (value: boolean | undefined) =>
      setTurns((t) => t.map((turn) => (turn.answerId === answerId ? { ...turn, helpful: value } : turn)));
    const before = turns.find((t) => t.answerId === answerId)?.helpful;
    mark(helpful);
    try {
      await assistantApi.rate(answerId, helpful);
    } catch (err) {
      mark(before);
      toast.error(errorMessage(err, "Could not save your rating."));
    }
  };

  return {
    turns,
    waitingFor,
    progress,
    failed,
    remaining,
    send,
    rate,
    stop: () => {
      if (waitingFor === null) return;
      setFailed({ question: waitingFor, problem: "Stopped." });
      abort();
    },
    clear: () => {
      abort();
      setTurns([]);
      setFailed(null);
    },
  };
}
