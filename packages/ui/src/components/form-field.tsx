import React from "react";
import { cn } from "../utils";

export interface FormFieldProps {
  /** Visible label text. */
  label: string;
  /** id of the control this label points at. */
  htmlFor?: string;
  required?: boolean;
  /** Validation message; replaces the hint when present. */
  error?: string;
  hint?: string;
  dark?: boolean;
  className?: string;
  children: React.ReactNode;
}

/** Label + control + error/hint wrapper. Use around any custom control (checkbox groups, pickers, native inputs). */
export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  required,
  error,
  hint,
  dark = false,
  className,
  children,
}) => (
  <div className={cn("w-full", className)}>
    <label
      htmlFor={htmlFor}
      className={cn(
        "block text-xs font-semibold uppercase tracking-wider mb-1.5",
        dark ? "text-slate-300" : "text-slate-700"
      )}
    >
      {label}
      {required && <span className="text-rose-500 ml-0.5">*</span>}
    </label>
    {children}
    {error ? (
      <p className="mt-1.5 text-xs text-rose-500 font-medium">{error}</p>
    ) : (
      hint && <p className={cn("mt-1 text-xs", dark ? "text-slate-400" : "text-slate-500")}>{hint}</p>
    )}
  </div>
);
