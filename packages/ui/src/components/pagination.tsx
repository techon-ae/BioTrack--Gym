import React from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "../utils";

export interface PaginationProps {
  /** 1-based current page. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  className?: string;
}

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
export const Pagination: React.FC<PaginationProps> = ({ page, pageCount, onPageChange, className }) => {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label="Pagination" className={cn("flex items-center justify-center gap-3", className)}>
      <button type="button" className={edge} onClick={() => onPageChange(page - 1)} disabled={page <= 1}>
        <ArrowLeft className="h-3.5 w-3.5" />
        Previous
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
        Next
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </nav>
  );
};
