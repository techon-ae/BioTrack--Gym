import React from "react";
import { cn } from "@biometric/ui";
import type { OverviewDay, OverviewDepartment } from "../hooks/useDashboardOverview";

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
    {...(onClick ? { type: "button" as const, onClick, title: `Open ${label.toLowerCase()}` } : {})}
    className={cn(
      "flex w-full items-center gap-4 rounded-3xl border border-white bg-white px-5 py-4 text-left shadow-card",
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

const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** The next round number at or above `n`, for the top of the chart's scale. */
const niceMax = (n: number) => {
  if (n <= 5) return 5;
  const step = n <= 20 ? 5 : n <= 60 ? 10 : n <= 200 ? 25 : 100;
  return Math.ceil(n / step) * step;
};

const SERIES = [
  { key: "present", label: "Present", color: "#22c55e" },
  { key: "absent", label: "Absent", color: "#f59e0b" },
  { key: "late", label: "Late", color: "#ef4444" },
] as const;

/** Present, absent and late people for each of the last days, as three lines. */
export const TrendChart: React.FC<{ days: OverviewDay[] }> = ({ days }) => {
  const W = 640;
  const H = 230;
  const pad = { l: 34, r: 14, t: 12, b: 28 };
  const value = (d: OverviewDay, key: (typeof SERIES)[number]["key"]) => (key === "absent" ? d.absent + d.notIn : d[key]);
  const max = niceMax(Math.max(1, ...days.flatMap((d) => SERIES.map((s) => value(d, s.key)))));
  const x = (i: number) => pad.l + (days.length <= 1 ? 0 : (i / (days.length - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const ticks = [0, 1, 2, 3].map((t) => Math.round((max / 3) * t));

  if (days.length === 0) return <p className="py-10 text-center text-sm text-ink-2">No attendance saved for these days yet.</p>;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Present, absent and late people for each of the last days">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e5e7eb" strokeDasharray="3 4" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6b7280">
              {t}
            </text>
          </g>
        ))}
        {days.map((d, i) => (
          <text key={d.date} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#6b7280">
            {shortDate(d.date)}
          </text>
        ))}
        {SERIES.map((s) => {
          const points = days.map((d, i) => `${x(i)},${y(value(d, s.key))}`);
          return (
            <g key={s.key}>
              {s.key === "present" && (
                <polygon points={`${x(0)},${y(0)} ${points.join(" ")} ${x(days.length - 1)},${y(0)}`} fill={s.color} opacity="0.1" />
              )}
              <polyline points={points.join(" ")} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              {days.map((d, i) => (
                <circle key={d.date} cx={x(i)} cy={y(value(d, s.key))} r="3.5" fill="#fff" stroke={s.color} strokeWidth="2">
                  <title>{`${shortDate(d.date)}: ${value(d, s.key)} ${s.label.toLowerCase()}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-ink-2">
        {SERIES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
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
            <span className="ml-auto pl-3 font-semibold tabular-nums text-ink">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** One bar per department: how many of its people have punched today. */
export const DepartmentBars: React.FC<{ rows: OverviewDepartment[] }> = ({ rows }) => {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-ink-2">No one has a shift today.</p>;
  return (
    <ul className="space-y-4">
      {rows.slice(0, 6).map((r) => {
        const pct = r.total > 0 ? (r.present / r.total) * 100 : 0;
        return (
          <li key={r.name}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium text-ink">{r.name}</span>
              <span className="shrink-0 tabular-nums text-ink-2">
                {r.present} / {r.total} ({Math.round(pct)}%)
              </span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
};
