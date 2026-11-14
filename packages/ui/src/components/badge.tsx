import React from "react";
import { cn } from "../utils";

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
    success: "bg-ok-soft text-ok border border-transparent font-medium",
    warning: "bg-warn-soft text-warn border border-transparent font-medium",
    danger: "bg-bad-soft text-bad border border-transparent font-medium",
    info: "bg-info-soft text-info border border-transparent font-medium",
    neutral: "bg-white text-ink-2 border border-transparent shadow-sm font-medium",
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
