import React from "react";
import { Search } from "lucide-react";
import { cn } from "../utils";
import { SelectBase, type SelectBaseProps } from "./select";
import { uiText } from "./ui-text";

export interface FilterBarProps {
  /** Dropdown filters, on the left. */
  children?: React.ReactNode;
  /** Search and export buttons, on the right. */
  right?: React.ReactNode;
  className?: string;
}

/** The row above a table: small filters on the left, search and exports on the right. */
export const FilterBar: React.FC<FilterBarProps> = ({ children, right, className }) => (
  <div className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
    <div className="flex flex-wrap items-center gap-2">{children}</div>
    {right && <div className="ms-auto flex max-w-full shrink-0 flex-wrap items-center gap-2">{right}</div>}
  </div>
);

export interface FilterSelectProps extends Omit<SelectBaseProps, "variant"> {
  /** Names the filter for screen readers, e.g. "Status". */
  label?: string;
}

/** A small outlined dropdown with a styled list. Use `<option>` children, like a native select. */
export const FilterSelect: React.FC<FilterSelectProps> = ({ label, children, ...props }) => (
  <SelectBase variant="compact" aria-label={label} {...props}>
    {children}
  </SelectBase>
);

export interface SearchFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "size"> {
  value: string;
  onValueChange: (value: string) => void;
}

/** A search box with a magnifier. */
export const SearchField: React.FC<SearchFieldProps> = ({ value, onValueChange, placeholder = uiText("Search..."), className, ...props }) => (
  <div className={cn("relative", className)}>
    <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
    <input
      type="search"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
      placeholder={placeholder}
      className="h-9 w-52 rounded-xl border border-line bg-white ps-9 pe-3 text-[13px] text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
      {...props}
    />
  </div>
);
