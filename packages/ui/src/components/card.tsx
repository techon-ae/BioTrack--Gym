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
    default: "bg-white border-white text-ink shadow-card",
    dark: "bg-[#0c0c10] border-transparent text-slate-100 shadow-float",
    plain: "bg-transparent border-transparent",
  };

  const hasPadding = /\bp-\d+\b/.test(className);

  return (
    <div
      className={cn(
        "rounded-3xl border",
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
