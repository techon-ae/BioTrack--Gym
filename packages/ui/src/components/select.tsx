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
    : "bg-white border-transparent text-ink focus:ring-primary/15";

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={selectId}
          className={cn(
            "block text-xs font-medium mb-1.5",
            dark ? "text-slate-300" : "text-ink-2"
          )}
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={cn(
          "w-full h-10 px-4 border rounded-full text-sm shadow-card transition-colors focus:outline-none focus:ring-2",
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
