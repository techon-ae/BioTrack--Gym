import React from "react";
import { cn } from "../utils";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  labelClassName?: string;
  dark?: boolean;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  helperText,
  labelClassName = "",
  dark = false,
  className = "",
  id,
  ...props
}) => {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

  const labelColor = dark
    ? "text-slate-300"
    : "text-ink-2";

  const inputStyles = dark
    ? error
      ? "bg-slate-950 border-rose-500 text-rose-300 placeholder:text-slate-600 focus:ring-rose-500"
      : "bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:ring-blue-500"
    : error
      ? "bg-white border-rose-400 text-rose-900 placeholder:text-slate-400 focus:ring-rose-400"
      : "bg-white border-transparent text-ink placeholder:text-ink-3 focus:ring-primary/15";

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className={cn(
            "block text-xs font-medium mb-1.5",
            labelColor,
            labelClassName
          )}
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={cn(
          "w-full h-10 px-4 border rounded-full text-sm shadow-card transition-colors focus:outline-none focus:ring-2",
          inputStyles,
          className
        )}
        {...props}
      />
      {error && <p className="mt-1.5 text-xs text-rose-500 font-medium">{error}</p>}
      {helperText && !error && (
        <p className={cn("mt-1 text-xs", dark ? "text-slate-400" : "text-slate-500")}>
          {helperText}
        </p>
      )}
    </div>
  );
};
