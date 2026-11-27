import React, { useState } from "react";
import { Button, FormDialog, Plus, RefreshCw, Skeleton } from "@biometric/ui";
import type { DayCheck } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { useAttendanceMutations, useDayCheck, type DayTarget } from "../hooks/useAttendance";
import { formatDay } from "../lib/dates";
import { DayPunches } from "./DayPunches";
import { DaySummary, readableTimes } from "./DaySummary";
import { DayTimeline } from "./DayTimeline";
import { AddPunchDialog } from "../../punches/components/AddPunchDialog";
import { addDays } from "@biometric/shared";
import type { RequestPreset } from "../../requests/components/RequestFormDialog";

/**
 * The punch the day most likely misses: with one counted punch, the check-out at the shift's
 * end; otherwise the check-in at its start (09:00 without a shift).
 */
function missingPunch(check: DayCheck): RequestPreset {
  const counted = check.punches.filter((p) => p.used).length;
  const shift = check.shift;
  const out = counted === 1;
  const date = out && shift?.crossesMidnight ? addDays(check.workDate, 1) : check.workDate;
  const time = shift ? (out ? shift.endTime : shift.startTime) : out ? "18:00" : "09:00";
  return {
    employeeId: check.employee.id,
    employeeLabel: `${check.employee.name} (${check.employee.code})`,
    punchTime: `${date}T${time.slice(0, 5)}`,
    punchState: out ? "CHECK_OUT" : "CHECK_IN",
  };
}

/** A day off with no punches misses none. */
function mayMissPunch(check: DayCheck): boolean {
  const status = check.fresh.kind === "ROW" ? check.fresh.result.status : null;
  const dayOff = status === "LEAVE" || status === "HOLIDAY" || status === "WEEKEND";
  return !dayOff || check.punches.some((p) => p.used);
}

interface DayCheckDialogProps {
  /** The day to explain; employeeId MY_DAY reads the signed-in employee's own day. */
  target: DayTarget | null;
  onClose: () => void;
  canRecalculate: boolean;
  /** Can add a missed punch directly (manual logs: add and approve). */
  canAddPunch?: boolean;
}

/**
 * "Why did this day get this result?" Answer first (status, reason, the numbers that matter),
 * then the timeline, anything else that explains the result, and the punches.
 */
export const DayCheckDialog: React.FC<DayCheckDialogProps> = ({ target, onClose, canRecalculate, canAddPunch = false }) => {
  const check = useDayCheck(target);
  const [adding, setAdding] = useState(false);
  const { recalculateDay } = useAttendanceMutations();
  const data = check.data;
  // A repair action: only offered when the saved result is behind and nothing is already redoing it.
  const offerRecalculate = !!data && canRecalculate && !data.upToDate && !data.queued;

  return (
    <>
      <FormDialog
        open={target !== null}
        onOpenChange={(open) => !open && onClose()}
        size="md"
        title={data ? data.employee.name : "Day check"}
        description={data ? `${formatDay(data.workDate)} · ID ${data.employee.code}` : "Loading..."}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
            {data && canAddPunch && mayMissPunch(data) && (
              <Button variant={offerRecalculate ? "outline" : "primary"} size="sm" onClick={() => setAdding(true)} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add missing punch
              </Button>
            )}
            {data && offerRecalculate && (
              <Button
                variant="primary"
                size="sm"
                isLoading={recalculateDay.isPending}
                onClick={() => recalculateDay.mutate({ employeeId: data.employee.id, date: data.workDate })}
                className="gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Recalculate this day
              </Button>
            )}
          </>
        }
      >
      {check.isLoading && (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      )}
      {check.isError && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMessage(check.error, "Could not load this day.")}
        </p>
      )}
      {data && <DayBody check={data} canRecalculate={canRecalculate} />}
      </FormDialog>
      {data && canAddPunch && <AddPunchDialog open={adding} onOpenChange={setAdding} preset={missingPunch(data)} />}
    </>
  );
};

/** Steps the top of the dialog already says: the shift, the kind of day and the result. */
const SHOWN_ABOVE = new Set(["SHIFT", "DAY_TYPE", "STATUS"]);

/** Under the summary, each part only when there is something to show: timeline, notes, punches. */
const DayBody: React.FC<{ check: DayCheck; canRecalculate: boolean }> = ({ check, canRecalculate }) => {
  const notes = check.trace.filter((step) => !step.quiet && !SHOWN_ABOVE.has(step.step));
  const hasPunches = check.punches.some((p) => p.reason !== "OTHER_DAY");

  return (
    <>
      <DaySummary check={check} canRecalculate={canRecalculate} />
      {hasPunches && <DayTimeline check={check} />}
      {notes.length > 0 && (
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700 marker:text-slate-400">
          {notes.map((step, i) => (
            <li key={i}>{readableTimes(step.text)}</li>
          ))}
        </ul>
      )}
      {hasPunches && (
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-2">Punches</h3>
          <DayPunches check={check} />
        </section>
      )}
    </>
  );
};
