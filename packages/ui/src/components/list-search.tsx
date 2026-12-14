import * as React from "react";
import { Search } from "lucide-react";
import { cn } from "../utils";
import { uiText } from "./ui-text";

export interface ListSearchProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  value: string;
  onValueChange: (value: string) => void;
  dark?: boolean;
}

/** The small search box above a pick list (Select, MultiDropdown, MultiSelect). */
export const ListSearch = React.forwardRef<HTMLInputElement, ListSearchProps>(
  ({ value, onValueChange, dark = false, className, placeholder = uiText("Search..."), ...props }, ref) => (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        ref={ref}
        type="text"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        placeholder={placeholder}
        aria-label={props["aria-label"] ?? uiText("Search the list")}
        className={cn(
          "h-8 w-full rounded-lg border ps-8 pe-2 text-xs focus:outline-none focus:ring-2",
          dark ? "border-slate-700 bg-slate-950 text-slate-100 focus:ring-blue-500" : "border-slate-200 bg-white text-slate-800 focus:ring-primary/20"
        )}
        {...props}
      />
    </div>
  )
);
ListSearch.displayName = "ListSearch";

/** Options whose label or description contains the query (case-insensitive). */
export function matchOptions<T extends { label: string; description?: string }>(options: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return options;
  return options.filter((o) => o.label.toLowerCase().includes(q) || (o.description ?? "").toLowerCase().includes(q));
}
