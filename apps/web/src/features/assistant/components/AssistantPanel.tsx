import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronRight, SquarePen, X, type LucideIcon } from "lucide-react";
import { Input } from "@biometric/ui";
import { ASSISTANT_QUESTION_MAX } from "@biometric/shared";
import { BrandMark } from "@/components/BrandMark";
import type { useAssistantChat } from "../hooks/useAssistantChat";

// The text formatter is large, so it is fetched only once there is an answer to draw.
const AnswerText = lazy(() => import("./AnswerText").then((m) => ({ default: m.AnswerText })));

export interface ExampleQuestion {
  text: string;
  icon: LucideIcon;
}

interface AssistantPanelProps {
  onClose: () => void;
  chat: ReturnType<typeof useAssistantChat>;
  /** Example questions that fit what this person may see. */
  examples: ExampleQuestion[];
}

/** Below this many questions left today, the number is shown. */
const SHOW_REMAINING_FROM = 10;

const HeaderButton: React.FC<{ label: string; icon: LucideIcon; onClick: () => void }> = ({ label, icon: Icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title={label}
    className="rounded-full p-2 text-ink-3 transition-colors hover:bg-slate-100 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
  >
    <Icon className="h-4 w-4" />
  </button>
);

const Question: React.FC<{ text: string; innerRef?: React.Ref<HTMLDivElement> }> = ({ text, innerRef }) => (
  <div ref={innerRef} className="flex justify-end">
    <p className="max-w-[82%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-white !shadow-none">{text}</p>
  </div>
);

const AnswerCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="max-w-full rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-3 text-ink">{children}</div>
);

const Waiting: React.FC = () => (
  <div className="flex">
    <AnswerCard>
      <span className="flex h-4 items-center gap-1" role="status" aria-label="Looking it up">
        {[0, 150, 300].map((delay) => (
          <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${delay}ms` }} />
        ))}
      </span>
    </AnswerCard>
  </div>
);

/** What is inside the assistant popup: the title, the messages and the question box. */
export const AssistantPanel: React.FC<AssistantPanelProps> = ({ onClose, chat, examples }) => {
  const [question, setQuestion] = useState("");
  const lastQuestion = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const waiting = chat.waitingFor !== null;
  const empty = chat.turns.length === 0 && !waiting && !chat.problem;
  const lastQuestionAt = chat.turns.map((t) => t.role).lastIndexOf("user");

  // While waiting, follow the end; once answered, show the answer from its question down.
  useEffect(() => {
    if (waiting || chat.problem) end.current?.scrollIntoView({ block: "end" });
    else lastQuestion.current?.scrollIntoView({ block: "start" });
  }, [chat.turns.length, waiting, chat.problem]);

  const send = (text: string) => {
    if (!text.trim() || waiting) return;
    chat.send(text.trim());
    setQuestion("");
  };

  return (
    <>
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <BrandMark className="h-9 w-9 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">BioTrack Help</h2>
          <p className="text-xs text-ink-2">Attendance, leave and devices</p>
        </div>
        {chat.turns.length > 0 && <HeaderButton label="New chat" icon={SquarePen} onClick={chat.clear} />}
        <HeaderButton label="Close" icon={X} onClick={onClose} />
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-slate-50 px-4 py-4 text-[13px] leading-relaxed" aria-live="polite">
        {empty && (
          <div className="space-y-4 pt-3">
            <div>
              <h3 className="text-lg font-semibold text-ink">How can we help?</h3>
              <p className="text-ink-2">Ask in your own words, or pick a question.</p>
            </div>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {examples.map(({ text, icon: Icon }) => (
                <li key={text}>
                  <button
                    type="button"
                    onClick={() => send(text)}
                    className="group flex w-full items-center gap-3 px-3.5 py-3 text-left text-ink transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-primary-soft"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span className="flex-1">{text}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {chat.turns.map((turn, i) =>
          turn.role === "user" ? (
            <Question key={i} text={turn.text} innerRef={i === lastQuestionAt ? lastQuestion : undefined} />
          ) : (
            <div key={i} className="flex">
              <AnswerCard>
                <Suspense fallback={<p className="whitespace-pre-wrap">{turn.text}</p>}>
                  <AnswerText text={turn.text} />
                </Suspense>
              </AnswerCard>
            </div>
          )
        )}
        {chat.waitingFor !== null && (
          <>
            <Question text={chat.waitingFor} />
            <Waiting />
          </>
        )}
        {chat.problem && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-700">
            {chat.problem}
          </p>
        )}
        <div ref={end} />
      </div>

      <form
        className="space-y-2 border-t border-slate-200 bg-white px-3 pb-2.5 pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(question);
        }}
      >
        <div className="relative">
          <Input
            id="assistant-question"
            aria-label="Your question"
            placeholder="Write your question"
            autoComplete="off"
            maxLength={ASSISTANT_QUESTION_MAX}
            className="!h-11 !rounded-full !pr-12"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={!question.trim() || waiting}
            className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white !shadow-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>
        <p className="text-center text-[11px] text-ink-2">
          {chat.remaining !== null && chat.remaining <= SHOW_REMAINING_FROM
            ? `${chat.remaining} questions left today.`
            : "Answers can be wrong. Check important numbers in Reports."}
        </p>
      </form>
    </>
  );
};
