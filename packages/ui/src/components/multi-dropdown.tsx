import * as React from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "../utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export interface MultiDropdownOption {
  value: string;
  label: string;
  /** Secondary text beside the label (a time range, a count). */
  description?: string;
  /** Greyed out and not pickable (unless already picked, so it can still be removed). */
  disabled?: boolean;
  /** Why it cannot be picked, shown under the label. */
  disabledReason?: string;
}

export interface MultiDropdownProps {
  options: MultiDropdownOption[];
  value: string[];
  onChange: (value: string[]) => void;
  id?: string;
  placeholder?: string;
  /** Shown inside the list when there are no options. */
  emptyText?: string;
  disabled?: boolean;
  dark?: boolean;
  className?: string;
  "aria-label"?: string;
  /** A search box above the list. On by default when there are more than 6 options. */
  searchable?: boolean;
}

/**
 * A dropdown that picks several values: the closed box shows what is picked as small tags (each with
 * an x to remove it), the open list has a checkbox per option. Use it instead of a row of toggle
 * buttons when there are many choices or each one needs a description.
 */
export const MultiDropdown: React.FC<MultiDropdownProps> = ({
  options,
  value,
  onChange,
  id,
  placeholder = "Select",
  emptyText = "Nothing to select.",
  disabled = false,
  dark = false,
  className,
  "aria-label": ariaLabel,
  searchable,
}) => {
  const [query, setQuery] = React.useState("");
  const showSearch = searchable ?? options.length > 6;
  const q = query.trim().toLowerCase();
  const visible = q ? options.filter((o) => o.label.toLowerCase().includes(q) || (o.description ?? "").toLowerCase().includes(q)) : options;
  const picked = options.filter((o) => value.includes(o.value));
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);

  return (
    <Popover onOpenChange={(open) => !open && setQuery("")}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-label={ariaLabel}
          className={cn(
            "flex min-h-[2.75rem] w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-sm focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
            dark
              ? "border-slate-700 bg-slate-950 text-slate-100 focus:border-blue-500 focus:ring-blue-500"
              : "border-line bg-white text-ink focus:border-primary focus:ring-primary/20",
            className
          )}
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {picked.length === 0 && <span className={dark ? "text-slate-500" : "text-ink-3"}>{placeholder}</span>}
            {picked.map((o) => (
              <span
                key={o.value}
                className={cn(
                  "inline-flex max-w-full items-center gap-1 rounded-lg py-0.5 pl-2 pr-1 text-xs font-medium",
                  dark ? "bg-slate-800 text-slate-100" : "bg-primary/10 text-primary"
                )}
              >
                <span className="truncate">{o.label}</span>
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label={`Remove ${o.label}`}
                  className="rounded p-0.5 hover:bg-black/10"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(o.value);
                  }}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </span>
              </span>
            ))}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent dark={dark} align="start" className="w-[var(--radix-popover-trigger-width)] min-w-64 overflow-hidden rounded-2xl border-slate-200 p-0 shadow-float">
        {(showSearch || value.length > 0) && (
          <div className={cn("space-y-2 border-b p-2.5", dark ? "border-slate-800" : "border-slate-100")}>
            {showSearch && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search"
                  aria-label="Search the list"
                  className={cn(
                    "h-9 w-full rounded-full border pl-9 pr-3 text-sm focus:outline-none focus:ring-2",
                    dark ? "border-slate-700 bg-slate-950 text-slate-100 focus:ring-blue-500" : "border-slate-200 bg-slate-50 text-ink placeholder:text-ink-3 focus:border-primary focus:ring-primary/20"
                  )}
                />
              </div>
            )}
            {value.length > 0 && (
              <div className="flex items-center justify-between px-1 text-xs">
                <span className={dark ? "text-slate-400" : "text-slate-500"}>{value.length} selected</span>
                <button type="button" onClick={() => onChange([])} className="font-medium text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                  Clear
                </button>
              </div>
            )}
          </div>
        )}
        <div className="max-h-64 space-y-0.5 overflow-y-auto p-1.5" role="listbox" aria-multiselectable="true">
          {options.length === 0 && <p className={cn("px-3 py-3 text-xs", dark ? "text-slate-400" : "text-slate-500")}>{emptyText}</p>}
          {options.length > 0 && visible.length === 0 && <p className={cn("px-3 py-3 text-xs", dark ? "text-slate-400" : "text-slate-500")}>No match for "{query}".</p>}
          {visible.map((o) => {
            const on = value.includes(o.value);
            const blocked = Boolean(o.disabled) && !on;
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={on}
                disabled={blocked}
                onClick={() => toggle(o.value)}
                className={cn(
                  "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  blocked
                    ? "cursor-not-allowed opacity-50"
                    : dark
                      ? "hover:bg-slate-800"
                      : on
                        ? "bg-primary-soft/70 hover:bg-primary-soft"
                        : "hover:bg-slate-100"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                    on ? "border-primary bg-primary text-white" : dark ? "border-slate-600" : "border-slate-300"
                  )}
                  aria-hidden="true"
                >
                  {on && <Check className="h-3 w-3" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium">{o.label}</span>
                    {o.description && <span className={cn("shrink-0 text-xs tabular-nums", dark ? "text-slate-400" : "text-slate-500")}>{o.description}</span>}
                  </span>
                  {blocked && o.disabledReason && <span className="block text-xs text-slate-500">{o.disabledReason}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
};
