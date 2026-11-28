import React, { useEffect, useRef, useState } from "react";
import { Send, Trash2, X } from "lucide-react";
import { Button, Input } from "@biometric/ui";
import { ASSISTANT_QUESTION_MAX } from "@biometric/shared";
import type { useAssistantChat } from "../hooks/useAssistantChat";

interface AssistantPanelProps {
  onClose: () => void;
  chat: ReturnType<typeof useAssistantChat>;
  /** Example questions that fit what this person may see. */
  examples: string[];
}

const Bubble: React.FC<{ own?: boolean; children: React.ReactNode }> = ({ own, children }) => (
  <div className={`flex ${own ? "justify-end" : "justify-start"}`}>
    <div
      className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
        own ? "rounded-br-md bg-primary text-white" : "rounded-bl-md bg-slate-100 text-ink"
      }`}
    >
      {children}
    </div>
  </div>
);

/** What is inside the assistant popup: the title, the messages and the question box. */
export const AssistantPanel: React.FC<AssistantPanelProps> = ({ onClose, chat, examples }) => {
  const [question, setQuestion] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const waiting = chat.waitingFor !== null;

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [chat.turns.length, chat.waitingFor, chat.problem]);

  const send = (text: string) => {
    if (!text.trim() || waiting) return;
    chat.send(text.trim());
    setQuestion("");
  };

  return (
    <>
      <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-white" aria-hidden="true">
          AI
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">BioTrack Assistant</h2>
          <p className="text-xs text-ink-3">Google Gemini. Answers can be wrong.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded-full p-1.5 text-ink-3 hover:bg-slate-100 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite">
        <Bubble>Hello! I am the BioTrack assistant. How can I help you today?</Bubble>
        {chat.turns.length === 0 && !waiting && (
          <div className="flex flex-col items-start gap-2">
            {examples.map((example) => (
              <Button key={example} variant="outline" size="sm" onClick={() => send(example)}>
                {example}
              </Button>
            ))}
          </div>
        )}
        {chat.turns.map((turn, i) => (
          <Bubble key={i} own={turn.role === "user"}>
            {turn.text}
          </Bubble>
        ))}
        {chat.waitingFor !== null && (
          <>
            <Bubble own>{chat.waitingFor}</Bubble>
            <Bubble>
              <span className="animate-pulse text-ink-2">Looking it up...</span>
            </Bubble>
          </>
        )}
        {chat.problem && (
          <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {chat.problem}
          </p>
        )}
        <div ref={end} />
      </div>

      <form
        className="space-y-2 border-t border-slate-200 px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(question);
        }}
      >
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Input
              id="assistant-question"
              aria-label="Your question"
              placeholder="Type a message..."
              autoComplete="off"
              maxLength={ASSISTANT_QUESTION_MAX}
              className="!rounded-full"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </div>
          <Button type="submit" variant="primary" size="sm" className="h-10 w-10 shrink-0 !px-0" aria-label="Send" disabled={!question.trim() || waiting}>
            <Send className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex items-center justify-between px-1 text-xs text-ink-3">
          <span>{chat.remaining !== null ? `${chat.remaining} questions left today` : "This chat is not saved."}</span>
          {chat.turns.length > 0 && (
            <button type="button" onClick={chat.clear} className="flex items-center gap-1 font-medium hover:text-ink">
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              Clear chat
            </button>
          )}
        </div>
      </form>
    </>
  );
};
