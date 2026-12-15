import React from "react";
import { EmptyState } from "@biometric/ui";
import { BarChart3 } from "lucide-react";
import { tr } from "@/i18n";

interface Props {
  points: { date: string; total: string }[];
  currency: string;
}

const dayLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric" });

/** Sales for the last 7 days as bars. Each bar has its amount above it, so the chart reads without hovering. */
export const SalesTrendChart: React.FC<Props> = ({ points, currency }) => {
  const max = Math.max(...points.map((p) => Number(p.total)), 0);
  if (max === 0) {
    return <EmptyState icon={BarChart3} title={tr("No sales in the last 7 days")} description={tr("Memberships and shop sales appear here as they are made.")} className="py-10" />;
  }
  const summary = points.map((p) => `${dayLabel(p.date)}: ${currency} ${p.total}`).join(", ");
  return (
    <div role="img" aria-label={summary} className="flex h-48 items-end gap-2 pt-6">
      {points.map((p, i) => {
        const value = Number(p.total);
        const last = i === points.length - 1;
        return (
          <div key={p.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="max-w-full truncate text-[11px] tabular-nums text-ink-2">{value > 0 ? Math.round(value).toLocaleString() : ""}</span>
            <div
              className={`w-full max-w-12 rounded-t-lg ${last ? "bg-primary" : "bg-primary/35"}`}
              style={{ height: `${Math.max((value / max) * 100, value > 0 ? 3 : 0)}%` }}
            />
            <span className={`text-[11px] ${last ? "font-semibold text-ink" : "text-ink-3"}`}>{dayLabel(p.date)}</span>
          </div>
        );
      })}
    </div>
  );
};
