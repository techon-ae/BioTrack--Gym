import React, { useState } from "react";
import {
  Button,
  Plus,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  RefreshCw,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@biometric/ui";
import type { DayCheck } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { useAttendanceMutations, useDayCheck, type DayTarget } from "../hooks/useAttendance";
import { formatDay } from "../lib/dates";
import { DayPunches } from "./DayPunches";
import { DaySummary } from "./DaySummary";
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

interface DayCheckDialogProps {
  /** The day to explain; employeeId MY_DAY reads the signed-in employee's own day. */
  target: DayTarget | null;
  onClose: () => void;
  canRecalculate: boolean;
  /** Can add a missed punch directly (manual logs: add and approve). */
  canAddPunch?: boolean;
}

/**
 * "Why did this day get this result?" Answer first (status, one sentence, six numbers),
 * the day on a timeline, then the details in two tabs: the steps, and the punches.
 */
export const DayCheckDialog: React.FC<DayCheckDialogProps> = ({ target, onClose, canRecalculate, canAddPunch = false }) => {
  const check = useDayCheck(target);
  const [adding, setAdding] = useState(false);
  const { recalculateDay } = useAttendanceMutations();
  const data = check.data;
  // A repair action: only offered when the saved result is behind and nothing is already redoing it.
  const offerRecalculate = !!data && canRecalculate && !data.upToDate && !data.queued;

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent dark={false} className="max-h-[92vh] w-full max-w-4xl overflow-y-auto p-0">
        <DialogHeader className="border-b border-slate-100 px-6 pb-4 pt-6">
          <DialogTitle className="text-xl">{data ? data.employee.name : "Day check"}</DialogTitle>
          <DialogDescription>
            {data ? `${formatDay(data.workDate)}, employee ${data.employee.code}. Why this day got its result.` : "Loading..."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 px-6 py-5">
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
        </div>

        <div className="sticky bottom-0 flex flex-col gap-3 border-t border-slate-100 bg-white px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-lg text-xs text-slate-500">
            {offerRecalculate
              ? "This saved result is behind the latest data, which happens after a change the app could not see (for example a fix made directly in the database). Recalculate saves the new result."
              : "Days update by themselves when punches, shifts, rules or requests change."}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
            {data && canAddPunch && (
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
          </div>
        </div>
      </DialogContent>
      {data && canAddPunch && <AddPunchDialog open={adding} onOpenChange={setAdding} preset={missingPunch(data)} />}
    </Dialog>
  );
};

const DayBody: React.FC<{ check: DayCheck; canRecalculate: boolean }> = ({ check, canRecalculate }) => (
  <>
    <DaySummary check={check} canRecalculate={canRecalculate} />
    <DayTimeline check={check} />
    <Tabs defaultValue="steps">
      <TabsList aria-label="Details">
        <TabsTrigger value="steps">How it was worked out</TabsTrigger>
        <TabsTrigger value="punches">Punches ({check.punches.filter((p) => p.used).length} counted)</TabsTrigger>
      </TabsList>
      <TabsContent value="steps" className="pt-4">
        <ol className="space-y-3">
          {check.trace.map((step, i) => (
            <li key={i} className="flex gap-3 text-sm leading-relaxed text-slate-700">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                {i + 1}
              </span>
              <span className="pt-0.5">{step.text}</span>
            </li>
          ))}
        </ol>
      </TabsContent>
      <TabsContent value="punches" className="pt-4">
        <DayPunches check={check} />
      </TabsContent>
    </Tabs>
  </>
);
