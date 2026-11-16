import React from "react";
import { AlertTriangle, CheckCircle2, Loader2, cn, formatClock } from "@biometric/ui";
import { SKIP_REASON_LABEL, type DayCheck } from "@biometric/shared";
import { clockIn, dateIn } from "../lib/dates";
import { StatusBadge, minutesText } from "./parts";

/** "18:05", "06:00 next day" for a night shift, or "-". */
function timeText(iso: string | null, check: DayCheck): string {
  if (!iso) return "-";
  return `${clockIn(iso, check.timeZone)}${dateIn(iso, check.timeZone) > check.workDate ? " next day" : ""}`;
}

/** The answer in one sentence: the last step says why the day got its status. */
export const verdictOf = (check: DayCheck) => check.trace[check.trace.length - 1]?.text ?? "";

/**
 * The top of the day check: the result and the one-line reason, the six numbers, and what
 * the result was based on (shift and rules). Everything else is one tab away.
 */
export const DaySummary: React.FC<{ check: DayCheck; canRecalculate: boolean }> = ({ check, canRecalculate }) => {
  const fresh = check.fresh.kind === "ROW" ? check.fresh.result : null;
  const { shift } = check;
  const facts: { label: string; value: string; tone?: string }[] = fresh
    ? [
        { label: "Check in", value: timeText(fresh.firstInAt, check) },
        { label: "Check out", value: timeText(fresh.lastOutAt, check) },
        { label: "Worked", value: minutesText(fresh.workedMinutes) },
        { label: "Late", value: minutesText(fresh.lateMinutes, true), tone: fresh.lateMinutes ? "text-amber-700" : undefined },
        {
          label: "Left early",
          value: minutesText(fresh.earlyLeaveMinutes, true),
          tone: fresh.earlyLeaveMinutes ? "text-amber-700" : undefined,
        },
        {
          label: "Overtime",
          value: minutesText(fresh.overtimeMinutes, true),
          tone: fresh.overtimeMinutes ? "text-blue-700" : undefined,
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          {fresh ? (
            <StatusBadge status={fresh.status} provisional={fresh.provisional} className="px-3 py-1 text-sm" />
          ) : (
            <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700">
              {check.fresh.kind === "SKIP" ? SKIP_REASON_LABEL[check.fresh.reason] : ""}
            </span>
          )}
          <p className="max-w-xl text-base text-slate-800">{verdictOf(check)}</p>
        </div>
        <SyncNote check={check} canRecalculate={canRecalculate} />
      </div>

      {fresh && (
        <dl className="grid grid-cols-3 overflow-hidden rounded-xl border border-slate-200 sm:grid-cols-6">
          {facts.map((f) => (
            <div key={f.label} className="flex flex-col-reverse gap-1 border-slate-100 px-4 py-3 odd:bg-white even:bg-slate-50/60">
              <dt className="text-xs text-slate-500">{f.label}</dt>
              <dd className={cn("text-lg font-semibold tabular-nums text-slate-900", f.tone)}>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-wrap gap-2 text-xs">
        <Pill label="Shift" value={shift ? `${shift.name}, ${formatClock(shift.startTime)} to ${formatClock(shift.endTime)}` : "None that day"} />
        <Pill label="Rules" value={check.ruleSetName ?? "None"} />
        <Pill label="Times in" value={check.timeZone} />
        {shift?.fromRoster && <Pill label="Shift from" value="locked roster (later edits do not change it)" />}
      </div>
    </div>
  );
};

const Pill: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-slate-700">
    <span className="text-slate-500">{label}:</span>
    <span className="font-medium">{value}</span>
  </span>
);

/** Whether the saved result matches a fresh calculation, in words. */
const SyncNote: React.FC<{ check: DayCheck; canRecalculate: boolean }> = ({ check, canRecalculate }) => {
  if (check.upToDate) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-emerald-700">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        {check.fresh.kind === "SKIP" ? "Nothing to save for this day" : "Saved result is up to date"}
      </span>
    );
  }
  if (check.queued) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-blue-700">
        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Updating now
      </span>
    );
  }
  return (
    <span className="inline-flex max-w-xs shrink-0 items-start gap-1.5 text-xs text-amber-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      {canRecalculate
        ? "The saved result is behind the latest data. Press Recalculate below to save the new one."
        : "The saved result is behind the latest data. Your admin can recalculate it."}
    </span>
  );
};
