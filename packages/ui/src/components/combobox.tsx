import React from "react";
import { Search } from "lucide-react";
import { cn } from "../utils";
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
  placeholder?: string;
  emptyText?: string;
  /** Shown under the list, e.g. "Showing the first 20. Type to narrow the search." */
  footer?: string;
  disabled?: boolean;
  dark?: boolean;
  id?: string;
  className?: string;
}

/** Searchable single-select for lists too long for a native select. */
export const Combobox: React.FC<ComboboxProps> = ({
  options,
  value,
  selectedLabel,
  onChange,
  onSearchChange,
  isLoading,
  placeholder = uiText("Search..."),
  emptyText = uiText("No results."),
  footer,
  disabled,
  dark = false,
  id,
  className,
}) => {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const listId = React.useId();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);

  const close = React.useCallback(() => {
    setOpen(false);
    setQuery("");
    onSearchChange("");
  }, [onSearchChange]);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open, close]);

  const select = (option: ComboboxOption) => {
    onChange(option.value, option);
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && options[active]) {
      e.preventDefault();
      select(options[active]);
    } else if (e.key === "Escape" && open) {
      e.stopPropagation();
      close();
    }
  };

  const surface = dark
    ? "bg-slate-950 border-slate-700 text-slate-100"
    : "bg-white border-slate-300 text-slate-900";
  const muted = dark ? "text-slate-400" : "text-slate-500";

  return (
    <div ref={rootRef} className={cn("relative w-full", className)}>
      <Search className={cn("pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2", muted)} aria-hidden="true" />
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        value={open ? query : selectedLabel ?? ""}
        // While searching, the current choice stays visible as the hint.
        placeholder={open && selectedLabel ? selectedLabel : placeholder}
        // Opens on a click or typing, not on focus: a dialog that focuses its first field must not pop the list over the form.
        onMouseDown={() => !disabled && setOpen(true)}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          setOpen(true);
          setActive(0);
          setQuery(e.target.value);
          onSearchChange(e.target.value);
        }}
        className={cn(
          "w-full py-2.5 ps-9 pe-9 border rounded-lg text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-blue-500",
          surface
        )}
      />
      {value && !disabled && (
        <button
          type="button"
          aria-label={uiText("Clear selection")}
          onClick={() => onChange("", null)}
          className={cn("absolute end-3 top-1/2 -translate-y-1/2 text-base leading-none", muted)}
        >
          ×
        </button>
      )}

      {open && (
        <div
          className={cn(
            "absolute z-20 mt-1 w-full rounded-lg border shadow-lg overflow-hidden",
            surface
          )}
        >
          <ul id={listId} role="listbox" className="max-h-72 overflow-y-auto">
            {isLoading && <li className={cn("px-3 py-2 text-xs", muted)}>{uiText("Searching...")}</li>}
            {!isLoading && options.length === 0 && (
              <li className={cn("px-3 py-2 text-xs", muted)}>{emptyText}</li>
            )}
            {options.map((option, index) => (
              <li
                key={option.value}
                role="option"
                aria-selected={option.value === value}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  select(option);
                }}
                className={cn(
                  "px-3 py-2 text-sm cursor-pointer",
                  index === active && (dark ? "bg-slate-800" : "bg-blue-50"),
                  option.value === value && "font-semibold"
                )}
              >
                <span className="block truncate">{option.label}</span>
                {option.description && (
                  <span className={cn("block text-xs truncate", muted)}>{option.description}</span>
                )}
              </li>
            ))}
          </ul>
          {footer && (
            <p
              className={cn(
                "px-3 py-1.5 text-[11px] border-t",
                muted,
                dark ? "border-slate-800" : "border-slate-100"
              )}
            >
              {footer}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
