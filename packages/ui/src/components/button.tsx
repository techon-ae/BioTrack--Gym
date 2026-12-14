import React from "react";
import { cn } from "../utils";
import { uiText } from "./ui-text";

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
    "inline-flex items-center justify-center font-medium rounded-full transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed select-none";

  const sizeStyles = {
    sm: "h-8 text-[13px] px-3 gap-1.5",
    md: "h-9 text-sm px-4 gap-2",
    lg: "h-11 text-base px-5 gap-2.5",
  };

  const variants = {
    primary:
      "bg-primary text-white shadow-sm hover:bg-primary-hover active:scale-[0.98]",
    secondary:
      "bg-white/70 text-ink hover:bg-white active:scale-[0.98]",
    outline:
      "border border-slate-300 bg-white text-ink shadow-sm hover:bg-row-hover hover:border-slate-400",
    danger:
      "bg-bad text-white hover:bg-red-800 active:bg-red-900",
    ghost:
      "text-ink-2 hover:text-ink hover:bg-slate-100",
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
          {uiText("Processing...")}
        </span>
      ) : (
        children
      )}
    </button>
  );
};
