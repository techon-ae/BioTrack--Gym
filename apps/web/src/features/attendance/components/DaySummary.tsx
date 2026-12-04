import React from "react";
import { AlertTriangle, Loader2, cn, formatClock } from "@biometric/ui";
import { DAY_STATUS_LABEL, type DayCheck } from "@biometric/shared";
import { clockIn, dateIn } from "../lib/dates";
import { StatusBadge, minutesText } from "./parts";

/** "18:05", "06:00 next day" for a night shift, or "-". */
function timeText(iso: string | null, check: DayCheck): string {
  if (!iso) return "-";
  return `${clockIn(iso, check.timeZone)}${dateIn(iso, check.timeZone) > check.workDate ? " next day" : ""}`;
}

/** The server writes times as "17:30"; show them the way this person reads times. */
export const readableTimes = (text: string) => text.replace(/\b(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/g, (time) => formatClock(time));

/** The answer in one sentence: the last step says why the day got its status. */
function verdictOf(check: DayCheck): string {
  let text = check.trace[check.trace.length - 1]?.text ?? "";
  // The badge beside it already names the status.
  if (check.fresh.kind === "ROW") text = text.replace(`${DAY_STATUS_LABEL[check.fresh.result.status]}: `, "");
  return readableTimes(text.charAt(0).toUpperCase() + text.slice(1));
}

interface Fact {
  label: string;
  value: string;
  tone?: string;
}

/** Only the numbers that say something about this day. */
function factsOf(check: DayCheck): Fact[] {
  const day = check.fresh.kind === "ROW" ? check.fresh.result : null;
  if (!day) return [];
  const facts: Fact[] = [];
  if (day.firstInAt) {
    facts.push({ label: "Check in", value: timeText(day.firstInAt, check) });
    facts.push(
      day.lastOutAt
        ? { label: "Check out", value: timeText(day.lastOutAt, check) }
        : day.provisional
          ? { label: "Check out", value: "Not yet" }
          : { label: "Check out", value: "Missing", tone: "text-orange-700" }
    );
  }
  if (day.workedMinutes > 0) facts.push({ label: "Worked", value: minutesText(day.workedMinutes) });
  if (day.breakMinutes > 0) facts.push({ label: "Break", value: minutesText(day.breakMinutes) });
  if (day.lateMinutes > 0) facts.push({ label: "Late", value: minutesText(day.lateMinutes), tone: "text-amber-700" });
  if (day.earlyLeaveMinutes > 0) facts.push({ label: "Left early", value: minutesText(day.earlyLeaveMinutes), tone: "text-amber-700" });
  if (day.overtimeMinutes > 0) facts.push({ label: "Overtime", value: minutesText(day.overtimeMinutes), tone: "text-blue-700" });
  return facts;
}

/** What kind of day it was, the shift hours and the rules it was judged by. */
function contextOf(check: DayCheck): string {
  const { shift, ruleSetName, fresh } = check;
  // A weekend or holiday result already names the kind of day.
  const day = fresh.kind === "ROW" && fresh.result.status !== fresh.result.dayType ? fresh.result : null;
  const dayType = day && { WORKING: "Working day", WEEKEND: "Weekend", HOLIDAY: "Holiday" }[day.dayType];
  const hours = shift
    ? `Shift ${formatClock(shift.startTime)} to ${formatClock(shift.endTime)}${shift.crossesMidnight ? " next day" : ""}`
    : "No shift";
  return [dayType, hours, ruleSetName && `Rules: ${ruleSetName}`].filter(Boolean).join(" · ");
}

/** The top of the day check: the result, the reason, what it was judged by, and the day's numbers. */
export const DaySummary: React.FC<{ check: DayCheck; canRecalculate: boolean }> = ({ check, canRecalculate }) => {
  const day = check.fresh.kind === "ROW" ? check.fresh.result : null;
  const facts = factsOf(check);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {day && <StatusBadge status={day.status} provisional={day.provisional} shiftOver={day.shiftOver} className="px-3 py-1 text-sm" />}
        <p className="text-base text-slate-800">{verdictOf(check)}</p>
        <p className="text-xs text-slate-500">{contextOf(check)}</p>
        <SyncNote check={check} canRecalculate={canRecalculate} />
      </div>

      {facts.length > 0 && (
        <dl className="flex flex-wrap gap-x-10 gap-y-3 rounded-xl border border-slate-200 px-4 py-3">
          {facts.map((f) => (
            <div key={f.label} className="flex flex-col-reverse gap-1">
              <dt className="text-xs text-slate-500">{f.label}</dt>
              <dd className={cn("text-lg font-semibold tabular-nums text-slate-900", f.tone)}>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
};

/** Said only when the saved result differs from a fresh calculation. */
const SyncNote: React.FC<{ check: DayCheck; canRecalculate: boolean }> = ({ check, canRecalculate }) => {
  if (check.upToDate) return null;
  if (check.queued) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-blue-700" role="status">
        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Updating now
      </p>
    );
  }
  return (
    <p className="flex items-start gap-1.5 text-xs text-amber-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      {canRecalculate
        ? "The saved result is out of date. Press Recalculate below to save this one."
        : "The saved result is out of date. Your admin can recalculate it."}
    </p>
  );
};
