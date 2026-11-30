import React, { Suspense, lazy } from "react";
import { ArrowRight, FilePen, RotateCw, ThumbsDown, ThumbsUp } from "lucide-react";
import type { AssistantAction } from "@biometric/shared";
import type { ChatTurn } from "../hooks/useAssistantChat";

// The text formatter is large, so it is fetched only once there is an answer to draw.
const AnswerText = lazy(() => import("./AnswerText").then((m) => ({ default: m.AnswerText })));

export const Question: React.FC<{ text: string; innerRef?: React.Ref<HTMLDivElement> }> = ({ text, innerRef }) => (
  <div ref={innerRef} className="flex justify-end">
    <p className="max-w-[82%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-white !shadow-none">{text}</p>
  </div>
);

const AnswerCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="max-w-full rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-3 text-ink">{children}</div>
);

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

const RateButton: React.FC<{ label: string; icon: typeof ThumbsUp; chosen: boolean; onClick: () => void }> = ({
  label,
  icon: Icon,
  chosen,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title={label}
    aria-pressed={chosen}
    className={`rounded-full p-1.5 transition-colors ${FOCUS} ${chosen ? "bg-primary-soft text-primary" : "text-ink-3 hover:bg-slate-100 hover:text-ink"}`}
  >
    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
  </button>
);

/** An answer with its buttons and the two ratings. */
export const Answer: React.FC<{
  turn: ChatTurn;
  onAction: (action: AssistantAction) => void;
  onRate: (answerId: string, helpful: boolean) => void;
}> = ({ turn, onAction, onRate }) => (
  <div className="flex flex-col items-start gap-1.5">
    <AnswerCard>
      <Suspense fallback={<p className="whitespace-pre-wrap">{turn.text}</p>}>
        <AnswerText text={turn.text} />
      </Suspense>
    </AnswerCard>
    <div className="flex flex-wrap items-center gap-1.5">
      {turn.actions?.map((action) => {
        const Icon = action.kind === "request" ? FilePen : ArrowRight;
        return (
          <button
            key={action.kind === "page" ? action.to : action.draft.type}
            type="button"
            onClick={() => onAction(action)}
            className={`flex items-center gap-1.5 rounded-full border border-primary/30 bg-white px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary-soft ${FOCUS}`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {action.title}
          </button>
        );
      })}
      {turn.answerId && (
        <span className="flex">
          <RateButton label="Helpful" icon={ThumbsUp} chosen={turn.helpful === true} onClick={() => onRate(turn.answerId!, true)} />
          <RateButton label="Not helpful" icon={ThumbsDown} chosen={turn.helpful === false} onClick={() => onRate(turn.answerId!, false)} />
        </span>
      )}
    </div>
  </div>
);

/** A page tag, whole or still being written, at the end of an answer on its way. The app hides it. */
const PAGE_TAG = /`?\[(p|pa|pag|page|page:[^\]]*)?\]?`?\s*$/;

/** The answer on its way: its text so far, or moving dots with what is being looked up. */
export const Waiting: React.FC<{ text?: string; status?: string | null }> = ({ text: written, status }) => {
  const text = written?.replace(PAGE_TAG, "");
  return (
  <div className="flex">
    <AnswerCard>
      {text ? (
        <Suspense fallback={<p className="whitespace-pre-wrap">{text}</p>}>
          <AnswerText text={text} />
        </Suspense>
      ) : (
        <span className="flex min-h-4 items-center gap-2" role="status" aria-label={status ?? "Looking it up"}>
          <span className="flex items-center gap-1">
            {[0, 150, 300].map((delay) => (
              <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${delay}ms` }} />
            ))}
          </span>
          {status && <span className="text-ink-2">{status}</span>}
        </span>
      )}
    </AnswerCard>
  </div>
  );
};

export const Failed: React.FC<{ problem: string; onRetry: () => void }> = ({ problem, onRetry }) => (
  <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-700">
    <span>{problem}</span>
    <button type="button" onClick={onRetry} className={`flex shrink-0 items-center gap-1 rounded-full text-xs font-semibold ${FOCUS}`}>
      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
      Try again
    </button>
  </div>
);
