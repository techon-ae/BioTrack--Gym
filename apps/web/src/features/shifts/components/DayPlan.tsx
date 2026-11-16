import React from "react";
import { Moon } from "lucide-react";
import { cn, formatClock } from "@biometric/ui";
import { HoursSummary } from "./section";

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

const LEGEND = [
  { label: "On time", swatch: "bg-emerald-300" },
  { label: "Late", swatch: "bg-rose-300" },
  { label: "Shift", swatch: "bg-blue-500" },
  { label: "Break", swatch: "bg-amber-300" },
  { label: "Counted after the end", swatch: "bg-orange-300" },
];

/**
 * The timetable laid out on a zoomed timeline, with the punch windows around the shift, then a plain
 * sentence for what each one means. Shown while adding or editing a timetable.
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
  /** True when the windows do not fit the shift: they are left off the picture. */
  windowsInvalid?: boolean;
}> = ({ start, end, crossesMidnight, breaks, checkInStart, checkInEnd, checkOutEnd, totalMinutes, breakMinutes, windowsInvalid }) => {
  const s = toMin(start);
  const e = crossesMidnight ? toMin(end) + DAY : toMin(end);
  const useWindows = !windowsInvalid;

  const inFrom = useWindows && checkInStart ? nearest(checkInStart, s) : s;
  const onTimeTo = useWindows && checkInEnd ? nearest(checkInEnd, s) : s;
  const outFrom = e;
  const outTo = useWindows && checkOutEnd ? nearest(checkOutEnd, e) : e;

  // Zoom to the shift and its windows, a half hour of air on each side, on whole hours.
  const lo = Math.floor((Math.min(s, inFrom) - 30) / 60) * 60;
  const hi = Math.ceil((Math.max(e, outTo) + 30) / 60) * 60;
  const width = hi - lo;
  const pct = (m: number) => `${((m - lo) / width) * 100}%`;
  const span = (a: number, b: number) => ({ left: pct(a), width: `${((b - a) / width) * 100}%` });

  const step = width <= 12 * 60 ? 60 : width <= 18 * 60 ? 120 : 180;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);

  const pauses = breaks
    .map((b) => {
      const a = nearest(b.startTime, s);
      return { name: b.name, a, b: a + (toMin(b.endTime) - toMin(b.startTime) + DAY) % DAY };
    })
    .filter((p) => p.a >= s && p.b <= e);

  const hasIn = Boolean(useWindows && checkInEnd);
  const hasOut = Boolean(useWindows && checkOutEnd);
  const clock = formatClock;

  return (
    <div className="space-y-4 rounded-lg border border-slate-200 p-4" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-700">Your day at a glance</span>
        {crossesMidnight && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-violet-700">
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            Night work, ends the next day
          </span>
        )}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-label="Colour key">
        {LEGEND.filter((l) => (l.label === "On time" || l.label === "Late" ? hasIn : l.label === "Counted after the end" ? hasOut : l.label === "Break" ? pauses.length > 0 : true)).map((l) => (
          <li key={l.label} className="inline-flex items-center gap-1.5">
            <span className={cn("h-2.5 w-2.5 rounded-sm", l.swatch)} aria-hidden="true" />
            {l.label}
          </li>
        ))}
      </ul>

      <div>
        <div className="relative h-9 overflow-hidden rounded-lg bg-slate-100" role="img" aria-label={`Shift ${clock(start)} to ${clock(end)}`}>
          {hasIn && onTimeTo > inFrom && (
            <span className="absolute inset-y-0 bg-emerald-300" style={span(inFrom, onTimeTo)} title={`On time from ${clock(checkInStart)} to ${clock(checkInEnd)}`} />
          )}
          {hasIn && e > onTimeTo && (
            <span className="absolute inset-y-0 bg-rose-300" style={span(onTimeTo, e)} title={`Late after ${clock(checkInEnd)}`} />
          )}
          {hasOut && outTo > outFrom && <span className="absolute inset-y-0 bg-orange-300" style={span(outFrom, outTo)} title={`Counted until ${clock(checkOutEnd)}`} />}
          <span className="absolute inset-y-1.5 rounded-md bg-blue-500" style={span(s, e)} title={`Shift ${clock(start)} to ${clock(end)}`} />
          {pauses.map((p) => (
            <span key={`${p.name}${p.a}`} className="absolute inset-y-1.5 bg-amber-300" style={span(p.a, p.b)} title={`${p.name} ${clock(`${String(Math.floor((p.a % DAY) / 60)).padStart(2, "0")}:${String(p.a % 60).padStart(2, "0")}`)}`} />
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

      <ul className="space-y-1.5 text-sm text-slate-700">
        <li>
          Shift runs <strong className="font-semibold">{clock(start)}</strong> to <strong className="font-semibold">{clock(end)}</strong>.
        </li>
        {hasIn && (
          <li>
            {checkInStart ? `Punches from ${clock(checkInStart)} count. ` : ""}Arriving by <strong className="font-semibold">{clock(checkInEnd)}</strong> is on time; after that it is{" "}
            <strong className="font-semibold">late</strong>.
          </li>
        )}
        <li>
          Leaving before {clock(end)} is <strong className="font-semibold">early leave</strong>.
        </li>
        {hasOut && (
          <li className="text-slate-500">Punches after {clock(checkOutEnd)} are ignored.</li>
        )}
      </ul>

      <HoursSummary total={totalMinutes} breaks={breakMinutes} />
    </div>
  );
};
