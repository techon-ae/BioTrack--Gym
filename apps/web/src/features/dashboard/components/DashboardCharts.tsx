import React from "react";
import { cn } from "@biometric/ui";
import { tr } from "@/i18n";

/** A pastel tile with a number: the row of totals at the top of the dashboard. */
export const KpiTile: React.FC<{
  label: string;
  value: React.ReactNode;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Tile background and the icon colour, e.g. "bg-emerald-50", "text-emerald-600". */
  tone: string;
  iconTone: string;
  /** Opens the list behind the number. Left out (no right to see it): the tile is not clickable. */
  onClick?: () => void;
}> = ({ label, value, hint, icon: Icon, tone, iconTone, onClick }) => {
  const Tile = onClick ? "button" : "div";
  return (
  <Tile
    {...(onClick ? { type: "button" as const, onClick, title: tr("Open {v}", { v: label.toLowerCase() }) } : {})}
    className={cn(
      "flex w-full items-center gap-4 rounded-3xl border border-white bg-white px-5 py-4 text-start shadow-card",
      onClick && "transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    )}
  >
    <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full", tone)}>
      <Icon className={cn("h-5 w-5", iconTone)} />
    </span>
    <span className="block min-w-0">
      <span className="block text-[13px] text-ink-2">{label}</span>
      <span className="block text-2xl font-semibold leading-tight tabular-nums tracking-tight text-ink">{value}</span>
      <span className="block text-xs text-ink-3">{hint}</span>
    </span>
  </Tile>
  );
};

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

/** A ring split by status, with the total in the middle. */
export const StatusDonut: React.FC<{ slices: DonutSlice[]; centerLabel: string }> = ({ slices, centerLabel }) => {
  const total = slices.reduce((n, s) => n + s.value, 0);
  const R = 62;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <svg viewBox="0 0 160 160" className="h-40 w-40" role="img" aria-label={slices.map((s) => `${s.value} ${s.label}`).join(", ")}>
        <circle cx="80" cy="80" r={R} fill="none" stroke="#eef0f3" strokeWidth="20" />
        {total > 0 &&
          slices
            .filter((s) => s.value > 0)
            .map((s) => {
              const len = (s.value / total) * C;
              const el = (
                <circle
                  key={s.label}
                  cx="80"
                  cy="80"
                  r={R}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="20"
                  strokeDasharray={`${len} ${C - len}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 80 80)"
                />
              );
              offset += len;
              return el;
            })}
        <text x="80" y="78" textAnchor="middle" fontSize="26" fontWeight="600" fill="#111827">
          {total}
        </text>
        <text x="80" y="96" textAnchor="middle" fontSize="11" fill="#6b7280">
          {centerLabel}
        </text>
      </svg>
      <ul className="space-y-2 text-sm">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: s.color }} />
            <span className="text-ink-2">{s.label}</span>
            <span className="ms-auto ps-3 font-semibold tabular-nums text-ink">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** One bar per department: how many of its people have punched today. */
