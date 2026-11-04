import React from "react";
import { cn } from "./utils";

export { cn };
export * from "./components/dialog";
export * from "./components/dropdown-menu";
export * from "./components/tabs";
export * from "./components/switch";
export * from "./components/data-table";
export * from "./components/toaster";
export { type ColumnDef } from "@tanstack/react-table";

// Re-export Lucide Icons for high convenience across monorepo
export * from "lucide-react";

// ==========================================
// 1. Button Component
// ==========================================
export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "danger" | "outline" | "ghost" | "dark";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = "primary",
  size = "md",
  isLoading = false,
  className = "",
  disabled,
  ...props
}) => {
  const baseStyles =
    "inline-flex items-center justify-center font-medium rounded-lg transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed select-none";

  const sizeStyles = {
    sm: "text-xs px-3 py-1.5 gap-1.5",
    md: "text-sm px-4 py-2.5 gap-2",
    lg: "text-base px-5 py-3 gap-2.5",
  };

  const variants = {
    primary:
      "bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-500 active:bg-blue-800 shadow-xs",
    secondary:
      "bg-slate-100 text-slate-800 hover:bg-slate-200 focus:ring-slate-400 active:bg-slate-300",
    outline:
      "border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 focus:ring-blue-500",
    danger:
      "bg-rose-600 text-white hover:bg-rose-700 focus:ring-rose-500 active:bg-rose-800 shadow-xs",
    ghost:
      "text-slate-600 hover:text-slate-900 hover:bg-slate-100 focus:ring-slate-400",
    dark:
      "bg-slate-800 text-slate-100 hover:bg-slate-700 border border-slate-700 focus:ring-slate-500",
  };

  return (
    <button
      className={cn(baseStyles, sizeStyles[size], variants[variant], className)}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="flex items-center gap-2">
          <svg
            className="animate-spin h-4 w-4 text-current"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v8H4z"
            ></path>
          </svg>
          Processing...
        </span>
      ) : (
        children
      )}
    </button>
  );
};

// ==========================================
// 2. Input Component
// ==========================================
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
    : "text-slate-700";

  const inputStyles = dark
    ? error
      ? "bg-slate-950 border-rose-500 text-rose-300 placeholder:text-slate-600 focus:ring-rose-500"
      : "bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:ring-blue-500"
    : error
      ? "bg-white border-rose-400 text-rose-900 placeholder:text-slate-400 focus:ring-rose-400"
      : "bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:ring-blue-500 focus:border-blue-500";

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className={cn(
            "block text-xs font-semibold uppercase tracking-wider mb-1.5",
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
          "w-full px-3.5 py-2.5 border rounded-lg text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1",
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

// ==========================================
// 3. Card Component
// ==========================================
export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  variant?: "default" | "dark" | "plain";
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = "default",
  className = "",
  ...props
}) => {
  const variantStyles = {
    default: "bg-white border-slate-200/80 text-slate-900 shadow-sm",
    dark: "bg-slate-900 border-slate-800 text-slate-100 shadow-xl",
    plain: "bg-transparent border-transparent",
  };

  const hasPadding = /\bp-\d+\b/.test(className);

  return (
    <div
      className={cn(
        "rounded-xl border",
        hasPadding ? "" : "p-6",
        variantStyles[variant],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

// ==========================================
// 4. Badge Component
// ==========================================
export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "success" | "warning" | "danger" | "info" | "neutral" | "purple";
  size?: "sm" | "md";
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = "neutral",
  size = "md",
  className = "",
  ...props
}) => {
  const sizeStyles = {
    sm: "px-2 py-0.5 text-[10px]",
    md: "px-2.5 py-0.5 text-xs",
  };

  const variants = {
    success: "bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium",
    warning: "bg-amber-50 text-amber-700 border border-amber-200 font-medium",
    danger: "bg-rose-50 text-rose-700 border border-rose-200 font-medium",
    info: "bg-blue-50 text-blue-700 border border-blue-200 font-medium",
    neutral: "bg-slate-100 text-slate-700 border border-slate-200 font-medium",
    purple: "bg-purple-50 text-purple-700 border border-purple-200 font-medium",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-medium",
        sizeStyles[size],
        variants[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
};

// ==========================================
// 5. Select Dropdown Component
// ==========================================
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


