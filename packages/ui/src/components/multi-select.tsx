import React from "react";
import { cn } from "../utils";
import { ListSearch, matchOptions } from "./list-search";
import { uiText } from "./ui-text";

export interface MultiSelectOption {
  value: string;
  label: string;
  /** Secondary text shown under the label. */
  description?: string;
}

export interface MultiSelectProps {
  options: MultiSelectOption[];
  value: string[];
  onChange: (value: string[]) => void;
  /** Shown when there are no options. */
  emptyText?: string;
  disabled?: boolean;
  dark?: boolean;
  className?: string;
  /** A search box above the list. On by default whenever there are options. */
  searchable?: boolean;
}

/** Scrollable checkbox list for picking several values. Wrap it in a FormField for the label. */
export const MultiSelect: React.FC<MultiSelectProps> = ({
  options,
  value,
  onChange,
  emptyText = uiText("Nothing to select."),
  disabled,
  dark = false,
  className,
  searchable,
}) => {
  const [query, setQuery] = React.useState("");
  const selected = new Set(value);
  const showSearch = searchable ?? options.length > 0;
  const visible = matchOptions(options, query);
  const muted = dark ? "text-slate-400" : "text-slate-500";

  const toggle = (optionValue: string) => {
    onChange(
      selected.has(optionValue)
        ? value.filter((v) => v !== optionValue)
        : [...value, optionValue]
    );
  };

  return (
    <div className="space-y-1.5">
      {showSearch && <ListSearch value={query} onValueChange={setQuery} dark={dark} disabled={disabled} />}
      <div
        className={cn(
          "max-h-40 overflow-y-auto rounded-lg border divide-y",
          dark
            ? "bg-slate-950 border-slate-700 divide-slate-800"
            : "bg-white border-slate-300 divide-slate-100",
          className
        )}
      >
        {options.length === 0 && <p className={cn("px-3 py-3 text-xs", muted)}>{emptyText}</p>}
        {options.length > 0 && visible.length === 0 && <p className={cn("px-3 py-3 text-xs", muted)}>No match for "{query}".</p>}
        {visible.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex items-start gap-2.5 px-3 py-2 text-sm cursor-pointer",
              dark ? "hover:bg-slate-900 text-slate-100" : "hover:bg-slate-50 text-slate-900",
              disabled && "opacity-60 cursor-not-allowed"
            )}
          >
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              checked={selected.has(option.value)}
              disabled={disabled}
              onChange={() => toggle(option.value)}
            />
            <span className="min-w-0">
              <span className="block truncate">{option.label}</span>
              {option.description && (
                <span className={cn("block text-xs truncate", muted)}>
                  {option.description}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
};
