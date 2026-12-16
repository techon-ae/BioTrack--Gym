import React, { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "../utils";
import { uiText } from "./ui-text";

export interface PaginationProps {
  /** 1-based current page. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  className?: string;
  /** With these, a "Showing 1-10 of 141 results" line is shown on the left. */
  total?: number;
  pageSize?: number;
  noun?: string;
  /** With these, a "Rows per page" choice is shown next to the pages. */
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (pageSize: number) => void;
  /** Shows a box to type a page number and jump to it. */
  jump?: boolean;
}

/** A box to type a page number; Enter or the button goes there (kept between 1 and the last page). */
const JumpToPage: React.FC<{ page: number; pageCount: number; onPageChange: (page: number) => void }> = ({ page, pageCount, onPageChange }) => {
  const [text, setText] = useState("");
  const go = () => {
    const n = Math.floor(Number(text));
    if (!Number.isFinite(n) || text.trim() === "") return;
    onPageChange(Math.min(Math.max(n, 1), pageCount));
    setText("");
  };
  return (
    <div className="flex items-center gap-1.5 text-[13px] text-ink-2">
      <label htmlFor="pagination-jump">{uiText("Page")}</label>
      <input
        id="pagination-jump"
        type="number"
        inputMode="numeric"
        min={1}
        max={pageCount}
        value={text}
        placeholder={String(page)}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && go()}
        className="h-8 w-16 rounded-full border border-slate-200 bg-white px-2 text-center text-[13px] tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
      />
      <button type="button" onClick={go} disabled={text.trim() === ""} className="h-8 rounded-full px-3 text-[13px] font-medium text-primary hover:bg-row-hover disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
        {uiText("Go")}
      </button>
    </div>
  );
};

/** The page numbers to show: always the first and last, the current page and its neighbours, "..." for gaps. */
export function pageWindow(page: number, pageCount: number): (number | "gap")[] {
  const keep = new Set<number>([1, pageCount, page - 1, page, page + 1]);
  const numbers = [...keep].filter((n) => n >= 1 && n <= pageCount).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  numbers.forEach((n, i) => {
    if (i > 0 && n - numbers[i - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

const edge =
  "inline-flex h-8 items-center gap-1.5 rounded-full border border-white bg-white shadow-card px-4 text-[13px] font-medium text-ink hover:bg-row-hover transition-colors disabled:opacity-40 disabled:hover:bg-white disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

/** "<- Previous  1 2 ... 9 10  Next ->", the active page as a solid accent square. */
export const Pagination: React.FC<PaginationProps> = ({ page, pageCount, onPageChange, className, total, pageSize, noun = "results", pageSizeOptions, onPageSizeChange, jump }) => {
  const summary = total !== undefined && pageSize !== undefined;
  if (pageCount <= 1 && !(summary && total > 0)) return null;
  const sizes = pageSizeOptions && onPageSizeChange && pageSize !== undefined ? pageSizeOptions : null;
  const from = summary ? (total === 0 ? 0 : (page - 1) * pageSize + 1) : 0;
  const to = summary ? Math.min(total, page * pageSize) : 0;
  return (
    <nav aria-label={uiText("Pagination")} className={cn("flex flex-wrap items-center gap-3", summary ? "justify-between" : "justify-center", className)}>
      {summary && (
        <p className="text-[13px] text-ink-2">
          {uiText("Showing")} <strong className="font-semibold text-ink tabular-nums">{from}-{to}</strong> {uiText("of")}{" "}
          <strong className="font-semibold text-ink tabular-nums">{total}</strong> {uiText(noun)}
        </p>
      )}
      {(pageCount > 1 || summary) && (
        <div className="flex flex-wrap items-center gap-3">
      {sizes && (
        <label className="flex items-center gap-1.5 text-[13px] text-ink-2">
          {uiText("Rows per page")}
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange?.(Number(e.target.value))}
            className="h-8 rounded-full border border-slate-200 bg-white px-2 text-[13px] tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            {sizes.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
      {jump && pageCount > 1 && <JumpToPage page={page} pageCount={pageCount} onPageChange={onPageChange} />}
      <button type="button" className={edge} onClick={() => onPageChange(page - 1)} disabled={page <= 1}>
        <ArrowLeft className="h-3.5 w-3.5" />
        {uiText("Previous")}
      </button>
      <div className="flex items-center gap-1">
        {pageWindow(page, pageCount).map((entry, i) =>
          entry === "gap" ? (
            <span key={`gap-${i}`} className="w-6 text-center text-ink-3 text-[13px]" aria-hidden="true">
              ...
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              aria-current={entry === page ? "page" : undefined}
              className={cn(
                "h-8 min-w-8 rounded-full px-2 text-[13px] font-medium tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                entry === page ? "bg-primary text-white" : "text-ink-2 hover:bg-row-hover hover:text-ink"
              )}
            >
              {entry}
            </button>
          )
        )}
      </div>
      <button type="button" className={edge} onClick={() => onPageChange(page + 1)} disabled={page >= pageCount}>
        {uiText("Next")}
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
        </div>
      )}
    </nav>
  );
};
