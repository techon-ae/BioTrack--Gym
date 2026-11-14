import React from "react";
import { cn } from "../utils";

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  /** Tailwind classes for the icon chip, e.g. "bg-blue-50 text-blue-600". */
  tone?: string;
  className?: string;
}

/** KPI tile: label, big number, optional hint and icon chip. */
export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  hint,
  icon: Icon,
  tone = "bg-primary text-white",
  className,
}) => (
  <div className={cn("rounded-3xl bg-white border border-white shadow-card p-5", className)}>
    <div className="flex items-center justify-between">
      <span className="text-[13px] font-medium text-ink-2">{label}</span>
      {Icon && (
        <span className={cn("w-10 h-10 rounded-full flex items-center justify-center", tone)}>
          <Icon className="w-[18px] h-[18px]" />
        </span>
      )}
    </div>
    <p className="text-3xl font-semibold text-ink mt-3 tabular-nums">{value}</p>
    {hint && <p className="text-xs text-slate-400 mt-1">{hint}</p>}
  </div>
);
