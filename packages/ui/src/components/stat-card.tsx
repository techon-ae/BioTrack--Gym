import React from "react";
import { cn } from "../utils";

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  /** Tailwind classes for the icon chip, e.g. "bg-primary-soft text-primary". */
  tone?: string;
  /** Dark dotted tile that stands out from the others. */
  featured?: boolean;
  className?: string;
}

/** KPI tile: label, big number, optional hint and icon chip. */
export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  hint,
  icon: Icon,
  tone = "bg-primary-soft text-primary",
  featured = false,
  className,
}) => (
  <div
    className={cn(
      "rounded-3xl p-5 transition-transform duration-200 hover:-translate-y-0.5",
      featured ? "tile-dark" : "bg-white border border-white shadow-card",
      className
    )}
  >
    <div className="flex items-center justify-between">
      <span className={cn("text-[13px] font-medium", featured ? "text-white/70" : "text-ink-2")}>{label}</span>
      {Icon && (
        <span className={cn("w-10 h-10 rounded-full flex items-center justify-center", featured ? "bg-white/20 text-white" : tone)}>
          <Icon className="w-[18px] h-[18px]" />
        </span>
      )}
    </div>
    <p className={cn("text-4xl font-semibold mt-3 tabular-nums tracking-tight", featured ? "text-white" : "text-ink")}>{value}</p>
    {hint && <p className={cn("text-xs mt-1", featured ? "text-white/55" : "text-slate-400")}>{hint}</p>}
  </div>
);
