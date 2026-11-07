import React from "react";
import { cn } from "../utils";

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  dark?: boolean;
}

export const Select: React.FC<SelectProps> = ({
  label,
  error,
  dark = false,
  children,
  className = "",
  id,
  ...props
}) => {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

  const selectStyles = dark
    ? "bg-slate-950 border-slate-700 text-slate-100 focus:border-blue-500 focus:ring-blue-500"
    : "bg-white border-slate-300 text-slate-900 focus:ring-blue-500 focus:border-blue-500";

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={selectId}
          className={cn(
            "block text-xs font-semibold uppercase tracking-wider mb-1.5",
            dark ? "text-slate-300" : "text-slate-700"
          )}
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={cn(
          "w-full px-3.5 py-2.5 border rounded-lg text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1",
          selectStyles,
          className
        )}
        {...props}
      >
        {children}
      </select>
      {error && <p className="mt-1.5 text-xs text-rose-500 font-medium">{error}</p>}
    </div>
  );
};
