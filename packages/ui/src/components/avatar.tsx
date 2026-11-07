import React from "react";
import { cn } from "../utils";

export interface AvatarProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Full name or username; initials are derived from it. */
  name?: string;
  size?: "sm" | "md" | "lg";
  tone?: "slate" | "blue" | "dark";
}

const SIZES = { sm: "w-7 h-7 text-[11px]", md: "w-9 h-9 text-xs", lg: "w-11 h-11 text-sm" };
const TONES = {
  slate: "bg-slate-100 text-slate-600",
  blue: "bg-blue-600 text-white",
  dark: "bg-slate-800 text-white",
};

export function getInitials(name?: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] || "?").slice(0, 2);
  return letters.toUpperCase();
}

/** Circular initials avatar. */
export const Avatar: React.FC<AvatarProps> = ({
  name,
  size = "md",
  tone = "slate",
  className,
  ...props
}) => (
  <span
    className={cn(
      "inline-flex items-center justify-center rounded-full font-semibold shrink-0",
      SIZES[size],
      TONES[tone],
      className
    )}
    {...props}
  >
    {getInitials(name)}
  </span>
);
