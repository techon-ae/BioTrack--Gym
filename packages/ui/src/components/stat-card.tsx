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
  tone = "bg-blue-50 text-blue-600",
  className,
}) => (
  <div className={cn("rounded-xl bg-white border border-slate-200 p-5", className)}>
    <div className="flex items-center justify-between">
      <span className="text-sm font-medium text-slate-500">{label}</span>
      {Icon && (
        <span className={cn("w-9 h-9 rounded-lg flex items-center justify-center", tone)}>
          <Icon className="w-[18px] h-[18px]" />
        </span>
      )}
    </div>
    <p className="text-3xl font-semibold text-slate-900 mt-3 tabular-nums">{value}</p>
    {hint && <p className="text-xs text-slate-400 mt-1">{hint}</p>}
  </div>
);
