import React from "react";
import { ChevronDown, Search } from "lucide-react";
import { cn } from "../utils";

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
    {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
  </div>
);

export interface FilterSelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  /** Shown in front of the chosen value, e.g. "Status". */
  label?: string;
}

/** A small outlined dropdown (a native select, so it works everywhere). */
export const FilterSelect: React.FC<FilterSelectProps> = ({ label, className, children, ...props }) => (
  <label className={cn("relative inline-flex items-center", className)}>
    {label && <span className="sr-only">{label}</span>}
    <select
      className="h-8 appearance-none rounded-full border border-transparent bg-white shadow-card pl-4 pr-8 text-[13px] font-medium text-ink hover:bg-row-hover transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
      {...props}
    >
      {children}
    </select>
    <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-2" aria-hidden="true" />
  </label>
);

export interface SearchFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "size"> {
  value: string;
  onValueChange: (value: string) => void;
}

/** A search box with a magnifier. */
export const SearchField: React.FC<SearchFieldProps> = ({ value, onValueChange, placeholder = "Search...", className, ...props }) => (
  <div className={cn("relative", className)}>
    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
    <input
      type="search"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
      placeholder={placeholder}
      className="h-9 w-52 rounded-full border border-transparent bg-white shadow-card pl-9 pr-3 text-[13px] text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
      {...props}
    />
  </div>
);
