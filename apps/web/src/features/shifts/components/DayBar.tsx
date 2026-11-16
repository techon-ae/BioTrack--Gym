import React from "react";
import { cn } from "@biometric/ui";
import { WEEKDAY_LABELS, clock12 } from "./shared";

const DAY = 24 * 60;
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** [from, to] minute spans for a time range; one past midnight is split in two. */
function spans(start: string, end: string): [number, number][] {
  const a = toMin(start);
  const b = toMin(end);
  return b > a ? [[a, b]] : [[a, DAY], [0, b]];
}

/** "9-18", "22-6", "7:30-15:15": the shortest way to read a time range on a calendar. */
export function compactRange(start: string, end: string): string {
  const short = (t: string) => (t.endsWith(":00") ? String(Number(t.slice(0, 2))) : `${Number(t.slice(0, 2))}:${t.slice(3)}`);
  return `${short(start)}-${short(end)}`;
}

/**
 * A 24-hour day with the timetable on it, and the breaks taken out of them. Night work
 * that ends the next day wraps around midnight and is drawn in violet, as everywhere else.
 * "lg" adds hour marks underneath (used while editing).
 */
export const DayBar: React.FC<{
  start: string;
  end: string;
  breaks?: { startTime: string; endTime: string }[];
  size?: "sm" | "lg";
  className?: string;
}> = ({ start, end, breaks = [], size = "sm", className }) => {
  if (!start || !end || start === end) return null;
  const night = end < start;
  const work = spans(start, end);
  const pauses = breaks.flatMap((b) => spans(b.startTime, b.endTime));
  const pct = (m: number) => `${(m / DAY) * 100}%`;
  const label = `Works ${start} to ${end}${night ? " the next day" : ""}${
    breaks.length ? `, breaks ${breaks.map((b) => `${clock12(b.startTime)} to ${clock12(b.endTime)}`).join(" and ")}` : ""
  }`;

  return (
    <div className={cn("w-full", className)} role="img" aria-label={label}>
      <div className={cn("relative overflow-hidden rounded-full bg-slate-100", size === "lg" ? "h-3" : "h-2")}>
        {/* faint marks every 6 hours so the eye can place the hours */}
        {[6, 12, 18].map((h) => (
          <span key={h} aria-hidden="true" className="absolute inset-y-0 w-px bg-white" style={{ left: pct(h * 60) }} />
        ))}
        {work.map(([a, b]) => (
          <span
            key={`w${a}`}
            aria-hidden="true"
            className={cn("absolute inset-y-0", night ? "bg-violet-500" : "bg-blue-500")}
            style={{ left: pct(a), width: pct(b - a) }}
          />
        ))}
        {pauses.map(([a, b]) => (
          <span
            key={`b${a}`}
            aria-hidden="true"
            className={cn("absolute inset-y-0", night ? "bg-violet-200" : "bg-blue-200")}
            style={{ left: pct(a), width: pct(b - a) }}
          />
        ))}
      </div>
      {size === "lg" && (
        <div aria-hidden="true" className="relative mt-1.5 h-3.5 text-[10px] tabular-nums text-slate-400">
          {[0, 6, 12, 18, 24].map((h) => (
            <span
              key={h}
              className={cn("absolute", h === 0 ? "" : h === 24 ? "-translate-x-full" : "-translate-x-1/2")}
              style={{ left: pct(h * 60) }}
            >
              {String(h).padStart(2, "0")}:00
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

/** Monday first, as most people read a week. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Which days a shift repeats on, as seven small boxes (or five for weeks of the month). */
export const WeekStrip: React.FC<{ periodType: "DAILY" | "WEEKLY"; weekdays: number[]; weeks: number[] }> = ({
  periodType,
  weekdays,
  weeks,
}) => {
  const items =
    periodType === "DAILY"
      ? WEEK_ORDER.map((d) => ({ key: d, short: WEEKDAY_LABELS[d].slice(0, 1), long: WEEKDAY_LABELS[d], on: weekdays.includes(d) }))
      : [1, 2, 3, 4, 5].map((w) => ({ key: w, short: String(w), long: `Week ${w}`, on: weeks.includes(w) }));
  const label =
    periodType === "DAILY"
      ? `Repeats on ${items.filter((i) => i.on).map((i) => i.long).join(", ")}`
      : `Repeats in ${items.filter((i) => i.on).map((i) => i.long).join(", ")} of the month`;
  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-1" role="img" aria-label={label}>
        {items.map((i) => (
          <span
            key={i.key}
            aria-hidden="true"
            title={i.long}
            className={cn(
              "flex h-5 w-5 items-center justify-center rounded-[5px] text-[10px] font-semibold",
              i.on ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-400"
            )}
          >
            {i.short}
          </span>
        ))}
      </div>
      {periodType === "WEEKLY" && <span className="text-xs text-slate-500">weeks of the month</span>}
    </div>
  );
};
