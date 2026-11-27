import React from "react";
import { cn, formatClock } from "@biometric/ui";
import { addDays, zonedTimeToUtc, type DayCheck } from "@biometric/shared";

const MARGIN_MS = 30 * 60_000;
/** Labels closer than this share of the width would overlap, so the later one is left out. */
const MIN_LABEL_GAP = 0.08;

/**
 * One day on a line: the shift hours as a pale band, the time at work as a bar inside it,
 * and each punch as a tick (counted ones solid, ignored ones faint). Only counted punches get
 * a time label, and labels that would overlap are skipped; the Punches tab lists them all.
 * Decorative: the summary and the punch list say the same thing in words.
 */
export const DayTimeline: React.FC<{ check: DayCheck }> = ({ check }) => {
  const { shift, timeZone, workDate } = check;
  const shiftStart = shift ? zonedTimeToUtc(workDate, shift.startTime, timeZone).getTime() : null;
  const shiftEnd = shift
    ? zonedTimeToUtc(shift.crossesMidnight ? addDays(workDate, 1) : workDate, shift.endTime, timeZone).getTime()
    : null;
  const punches = check.punches.filter((p) => p.reason !== "OTHER_DAY");
  const times = [shiftStart, shiftEnd, ...punches.map((p) => Date.parse(p.at))].filter((t): t is number => t !== null);
  if (times.length === 0) return null;

  const lo = Math.min(...times) - MARGIN_MS;
  const hi = Math.max(...times) + MARGIN_MS;
  const share = (t: number) => (t - lo) / (hi - lo);
  const pos = (t: number) => `${share(t) * 100}%`;

  const fresh = check.fresh.kind === "ROW" ? check.fresh.result : null;
  const workStart = fresh?.firstInAt ? Date.parse(fresh.firstInAt) : null;
  const workEnd = fresh?.lastOutAt ? Date.parse(fresh.lastOutAt) : null;

  // Label first and last counted punch always; others only where there is room.
  const used = punches.filter((p) => p.used).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const kept: { id: string; at: number }[] = [];
  used.forEach((p, i) => {
    const at = share(Date.parse(p.at));
    const prev = kept[kept.length - 1];
    if (!prev || at - prev.at >= MIN_LABEL_GAP) kept.push({ id: String(p.id), at });
    // The last punch (check-out) always wins over a crowded neighbour, unless that is the check-in.
    else if (i === used.length - 1 && kept.length > 1) kept[kept.length - 1] = { id: String(p.id), at };
  });
  const labelled = new Set(kept.map((k) => k.id));

  return (
    <div aria-hidden="true" className="space-y-2">
      <div className="relative h-24 rounded-xl bg-slate-50 px-2">
        {shiftStart !== null && shiftEnd !== null && (
          <>
            <div
              className="absolute top-9 h-6 rounded-md bg-blue-100/80 ring-1 ring-inset ring-blue-200"
              style={{ left: pos(shiftStart), width: `${(share(shiftEnd) - share(shiftStart)) * 100}%` }}
            />
            {[
              [shiftStart, formatClock(shift?.startTime)],
              [shiftEnd, formatClock(shift?.endTime)],
            ].map(([t, label]) => (
              <span
                key={String(t)}
                className="absolute top-[4.25rem] -translate-x-1/2 whitespace-nowrap text-[11px] tabular-nums text-blue-700"
                style={{ left: pos(t as number) }}
              >
                {label}
              </span>
            ))}
          </>
        )}
        {workStart !== null && workEnd !== null && (
          <div
            className="absolute top-[2.65rem] h-2.5 rounded-full bg-blue-600"
            style={{ left: pos(workStart), width: `${(share(workEnd) - share(workStart)) * 100}%` }}
          />
        )}
        {punches.map((p) => (
          <div
            key={p.id}
            className={cn("absolute top-7 h-10 w-0 border-l-2", p.used ? "border-slate-800" : "border-dashed border-slate-300")}
            style={{ left: pos(Date.parse(p.at)) }}
          />
        ))}
        {used
          .filter((p) => labelled.has(String(p.id)))
          .map((p) => (
            <span
              key={p.id}
              className="absolute top-1.5 -translate-x-1/2 rounded bg-white px-1 text-[11px] font-medium tabular-nums text-slate-900 shadow-sm"
              style={{ left: pos(Date.parse(p.at)) }}
            >
              {formatClock(p.localTime, { seconds: true })}
            </span>
          ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
        {shift && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-5 rounded-sm bg-blue-100 ring-1 ring-inset ring-blue-200" /> Shift hours
          </span>
        )}
        {workStart !== null && workEnd !== null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-5 rounded-full bg-blue-600" /> Time at work
          </span>
        )}
        {used.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-0 border-l-2 border-slate-800" /> Punch counted
          </span>
        )}
        {punches.some((p) => !p.used) && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-0 border-l-2 border-dashed border-slate-300" /> Punch ignored
          </span>
        )}
      </div>
    </div>
  );
};
