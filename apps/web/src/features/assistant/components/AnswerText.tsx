import React from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

const Heading: React.FC<{ children?: React.ReactNode }> = ({ children }) => <p className="font-semibold text-ink">{children}</p>;

const PARTS: Components = {
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  p: ({ children }) => <p>{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-4 marker:text-ink-3">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal space-y-1 pl-4 marker:text-ink-3">{children}</ol>,
  hr: () => <hr className="border-slate-200" />,
  // Wide tables scroll inside the answer, not the whole chat.
  table: ({ children }) => (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full border-collapse text-left text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-slate-50 text-ink-2">{children}</thead>,
  th: ({ children }) => <th className="whitespace-nowrap px-3 py-2 font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-t border-slate-100 px-3 py-2 align-top">{children}</td>,
};

/**
 * An answer with its bold text, lists and tables. Answers quote data that people typed, so links and
 * pictures are never made (only their text is kept) and HTML is ignored.
 */
export const AnswerText: React.FC<{ text: string }> = ({ text }) => (
  <div className="space-y-2.5 break-words">
    <Markdown remarkPlugins={[remarkGfm]} components={PARTS} disallowedElements={["a", "img"]} unwrapDisallowed skipHtml>
      {text}
    </Markdown>
  </div>
);
