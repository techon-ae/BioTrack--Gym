import React from "react";
import { X } from "lucide-react";

interface FilterChipProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  /** Accessible name of the clear button, e.g. "Clear search". */
  clearLabel: string;
  onClear: () => void;
}

/** An active filter beside the page title, with one button to remove it. */
export const FilterChip: React.FC<FilterChipProps> = ({ icon: Icon, label, clearLabel, onClear }) => (
  <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 py-0.5 ps-2.5 pe-1 text-xs font-medium text-blue-800">
    <Icon className="h-3 w-3 shrink-0 text-blue-600" aria-hidden="true" />
    <span className="truncate">{label}</span>
    <button
      type="button"
      onClick={onClear}
      aria-label={clearLabel}
      title={clearLabel}
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-blue-600 hover:bg-blue-100 hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
    >
      <X className="h-3 w-3" />
    </button>
  </span>
);
