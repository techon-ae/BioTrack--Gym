import React from "react";
import { cn } from "../utils";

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
