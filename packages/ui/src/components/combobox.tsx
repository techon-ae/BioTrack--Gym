import React from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "../utils";
import { ListSearch } from "./list-search";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { uiText } from "./ui-text";

export interface ComboboxOption {
  value: string;
  label: string;
  /** Secondary text shown under the label. */
  description?: string;
}

export interface ComboboxProps {
  /** Options for the current search. The parent fetches them (server-side search). */
  options: ComboboxOption[];
  /** Selected value, or "" for none. */
  value: string;
  /** Label shown for the selected value; the options may no longer contain it. */
  selectedLabel?: string;
  onChange: (value: string, option: ComboboxOption | null) => void;
  /** Called as the user types; the parent debounces and fetches. Called with "" on close. */
  onSearchChange: (text: string) => void;
  isLoading?: boolean;
  /** More rows exist on the server: the next page is asked for when the list is scrolled to its end. */
  hasMore?: boolean;
  onLoadMore?: () => void;
  isLoadingMore?: boolean;
  placeholder?: string;
  emptyText?: string;
  /** Shown under the list, e.g. "Showing the first 20. Type to narrow the search." */
  footer?: string;
  disabled?: boolean;
  dark?: boolean;
  id?: string;
  className?: string;
}

/**
 * Searchable single-select for lists too long for a native select. It looks and opens like `Select`
 * (same box, chevron and list); the search box inside the list asks the parent for new options.
 */
export const Combobox: React.FC<ComboboxProps> = ({
  options,
  value,
  selectedLabel,
  onChange,
  onSearchChange,
  isLoading,
  hasMore,
  onLoadMore,
  isLoadingMore,
  placeholder = uiText("Search..."),
  emptyText = uiText("No results."),
  footer,
  disabled,
  dark = false,
  id,
  className,
}) => {
  const searchRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [endOfList, setEndOfList] = React.useState<HTMLDivElement | null>(null);

  // Asks for the next page when the end of the list scrolls into view (and again if it is still in view after the page arrives).
  React.useEffect(() => {
    if (!endOfList || !hasMore || !onLoadMore || isLoading || isLoadingMore) return;
    const watcher = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && onLoadMore(), { root: listRef.current, rootMargin: "0px 0px 48px 0px" });
    watcher.observe(endOfList);
    return () => watcher.disconnect();
  }, [endOfList, hasMore, onLoadMore, isLoading, isLoadingMore, options.length]);

  const setOpenState = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setQuery("");
      onSearchChange("");
    }
  };

  const select = (option: ComboboxOption) => {
    onChange(option.value, option);
    setOpenState(false);
  };

  const move = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const rows = [...(listRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    if (rows.length === 0) return;
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "ArrowDown" ? (at + 1) % rows.length : (at - 1 + rows.length) % rows.length;
    rows[next].focus();
  };

  const muted = dark ? "text-slate-400" : "text-slate-500";
  const label = value ? selectedLabel : "";

  return (
    <Popover open={open && !disabled} onOpenChange={setOpenState}>
      <div className={cn("relative w-full", className)}>
        <PopoverTrigger asChild>
          <button
            type="button"
            id={id}
            disabled={disabled}
            aria-haspopup="listbox"
            className={cn(
              "flex h-10 w-full items-center justify-between gap-2 rounded-xl border px-4 text-start text-sm transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
              dark
                ? "border-slate-700 bg-slate-950 text-slate-100 focus:border-blue-500 focus:ring-blue-500"
                : "border-line bg-white text-ink focus:border-primary focus:ring-primary/20"
            )}
          >
            <span className={cn("truncate", !label && (dark ? "text-slate-500" : "text-ink-3"))}>{label || placeholder}</span>
            <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-400 transition-transform", open && "rotate-180")} aria-hidden="true" />
          </button>
        </PopoverTrigger>
        {value && !disabled && (
          <button
            type="button"
            aria-label={uiText("Clear selection")}
            onClick={() => onChange("", null)}
            className={cn("absolute end-10 top-1/2 -translate-y-1/2 rounded p-0.5 hover:text-ink", muted)}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      <PopoverContent
        dark={dark}
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-40 overflow-hidden rounded-2xl p-1.5"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          searchRef.current?.focus();
        }}
      >
        <ListSearch
          ref={searchRef}
          className="mb-1.5"
          dark={dark}
          value={query}
          onValueChange={(text) => {
            setQuery(text);
            onSearchChange(text);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") move(e);
            else if (e.key === "Enter") {
              e.preventDefault();
              if (options[0]) select(options[0]);
            }
          }}
        />
        <div ref={listRef} onKeyDown={move} role="listbox" className="max-h-64 space-y-0.5 overflow-y-auto">
          {isLoading && <p className={cn("px-3 py-2 text-xs", muted)}>{uiText("Searching...")}</p>}
          {!isLoading && options.length === 0 && <p className={cn("px-3 py-3 text-center text-xs", muted)}>{emptyText}</p>}
          {options.map((option) => {
            const chosen = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={chosen}
                onClick={() => select(option)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  chosen
                    ? dark
                      ? "bg-slate-800 font-semibold text-white"
                      : "bg-primary/10 font-semibold text-primary"
                    : dark
                      ? "text-slate-200 hover:bg-slate-800"
                      : "text-slate-700 hover:bg-slate-100"
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{option.label}</span>
                  {option.description && <span className={cn("block truncate text-xs font-normal", muted)}>{option.description}</span>}
                </span>
                {chosen && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
          {hasMore && <div ref={setEndOfList} className="h-px" aria-hidden="true" />}
          {isLoadingMore && <p className={cn("px-3 py-2 text-center text-xs", muted)}>{uiText("Loading more...")}</p>}
        </div>
        {footer && <p className={cn("mt-1 border-t px-3 pt-1.5 text-[11px]", muted, dark ? "border-slate-800" : "border-slate-100")}>{footer}</p>}
      </PopoverContent>
    </Popover>
  );
};
