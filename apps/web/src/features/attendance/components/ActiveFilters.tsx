import React from "react";
import { X } from "@biometric/ui";

export interface FilterChip {
  key: string;
  label: string;
  onClear: () => void;
}

/** What is narrowing the list right now, each removable, plus "Clear all". Hidden when nothing is. */
export const ActiveFilters: React.FC<{ chips: FilterChip[]; onClearAll: () => void }> = ({ chips, onClearAll }) => {
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" aria-label="Active filters">
      <span className="text-slate-500">Showing only</span>
      {chips.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-3 pr-1 text-slate-800">
          {c.label}
          <button
            type="button"
            onClick={c.onClear}
            aria-label={`Remove filter: ${c.label}`}
            className="rounded-full p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </span>
      ))}
      {chips.length > 1 && (
        <button
          type="button"
          onClick={onClearAll}
          className="rounded px-1 font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          Clear all
        </button>
      )}
    </div>
  );
};
