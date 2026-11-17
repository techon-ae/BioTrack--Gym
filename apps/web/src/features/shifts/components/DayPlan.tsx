import React from "react";
import { Moon } from "lucide-react";
import { cn, formatClock } from "@biometric/ui";
import { formatDuration } from "./shared";

const DAY = 24 * 60;
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** The copy of a clock time (this day, the day before or after) that lies closest to `anchor`. */
const nearest = (time: string, anchor: number) => {
  const base = toMin(time);
  return [base - DAY, base, base + DAY].reduce((best, c) => (Math.abs(c - anchor) < Math.abs(best - anchor) ? c : best));
};

/** "9 AM", "12 PM", "6 PM" for a minute count that may run past midnight. */
const hourLabel = (minute: number) => {
  const h = ((Math.floor(minute / 60) % 24) + 24) % 24;
  return `${h % 12 === 0 ? 12 : h % 12} ${h >= 12 ? "PM" : "AM"}`;
};

/**
 * The timetable as one bar (the shift, with its breaks) and three plain lines: the hours, when
 * arriving is late, and how long the day is. Shown while adding or editing a timetable.
 */
export const DayPlan: React.FC<{
  start: string;
  end: string;
  crossesMidnight: boolean;
  breaks: { name: string; startTime: string; endTime: string }[];
  checkInStart: string;
  checkInEnd: string;
  checkOutEnd: string;
  totalMinutes: number;
  breakMinutes: number;
  /** Hours that make a full day and a half day (the defaults when the timetable sets none). */
  fullMinutes: number;
  halfMinutes: number;
  /** True when the windows do not fit the shift. */
  windowsInvalid?: boolean;
}> = ({ start, end, crossesMidnight, breaks, checkInEnd, totalMinutes, breakMinutes, fullMinutes, halfMinutes, windowsInvalid }) => {
  const s = toMin(start);
  const e = crossesMidnight ? toMin(end) + DAY : toMin(end);
  const clock = formatClock;

  // Zoom to the shift with a half hour of air on each side, on whole hours.
  const lo = Math.floor((s - 30) / 60) * 60;
  const hi = Math.ceil((e + 30) / 60) * 60;
  const width = hi - lo;
  const pct = (m: number) => `${((m - lo) / width) * 100}%`;
  const span = (a: number, b: number) => ({ left: pct(a), width: `${((b - a) / width) * 100}%` });

  const step = width <= 12 * 60 ? 60 : width <= 18 * 60 ? 120 : 180;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);

  const pauses = breaks
    .map((b) => {
      const a = nearest(b.startTime, s);
      return { name: b.name, a, b: a + ((toMin(b.endTime) - toMin(b.startTime) + DAY) % DAY) };
    })
    .filter((p) => p.a >= s && p.b <= e);

  const working = Math.max(0, totalMinutes - breakMinutes);

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 p-4" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-700">Your day</span>
        {crossesMidnight && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-violet-700">
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            Night work, ends the next day
          </span>
        )}
      </div>

      <div>
        <div className="relative h-7 overflow-hidden rounded-lg bg-slate-100" role="img" aria-label={`Shift ${clock(start)} to ${clock(end)}`}>
          <span className="absolute inset-y-1 rounded-md bg-blue-500" style={span(s, e)} title={`Shift ${clock(start)} to ${clock(end)}`} />
          {pauses.map((p) => (
            <span key={`${p.name}${p.a}`} className="absolute inset-y-1 bg-amber-300" style={span(p.a, p.b)} title={p.name} />
          ))}
        </div>
        <div className="relative mt-1.5 h-4 text-[10px] tabular-nums text-slate-500" aria-hidden="true">
          {ticks.map((t, i) => (
            <span
              key={t}
              className={cn("absolute", i === 0 ? "" : i === ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2")}
              style={{ left: pct(t) }}
            >
              {hourLabel(t)}
            </span>
          ))}
        </div>
      </div>

      <ul className="space-y-1 text-sm text-slate-700">
        <li>
          Works <strong className="font-semibold">{clock(start)}</strong> to <strong className="font-semibold">{clock(end)}</strong>
          {breakMinutes > 0 ? `, with a ${formatDuration(breakMinutes)} break` : ""}.
        </li>
        {checkInEnd && !windowsInvalid && (
          <li>
            On time until <strong className="font-semibold">{clock(checkInEnd)}</strong>. After that it is late.
          </li>
        )}
        <li>
          Working time <strong className="font-semibold text-blue-600">{formatDuration(working)}</strong>.
        </li>
        <li>
          Worked <strong className="font-semibold">{formatDuration(fullMinutes)}</strong> or more is a <strong className="font-semibold">full day</strong>.{" "}
          <strong className="font-semibold">{formatDuration(halfMinutes)}</strong> up to that is a <strong className="font-semibold">half day</strong>.
          Less is <strong className="font-semibold">absent</strong>.
        </li>
      </ul>
    </div>
  );
};
