import React from "react";
import { AlertTriangle, Button, CheckCircle2, Loader2 } from "@biometric/ui";
import { useAttendanceQueue } from "../hooks/useAttendance";
import { useLiveStatus } from "../hooks/useAttendanceLive";

/**
 * Progress of a range recalculation, from the shared queue. The queue also holds other
 * waiting work, so "left" is everything still waiting in the person's data access, capped
 * at the size of this job. Updates live (or every minute without the live stream).
 */
export const RecalculateProgress: React.FC<{ queued: number; onClose: () => void }> = ({ queued, onClose }) => {
  const queue = useAttendanceQueue(true);
  const live = useLiveStatus();
  const failed = queue.data?.failedCount ?? 0;
  const waiting = queue.data ? Math.max(0, queue.data.pending - failed) : queued;
  const left = Math.min(waiting, queued);
  const done = queued - left;
  const pct = queued > 0 ? Math.round((done / queued) * 100) : 100;
  const finished = left === 0;

  return (
    <div className="space-y-4 pt-2">
      <div className="space-y-2" role="status" aria-live="polite">
        <p className="flex items-center gap-2 text-sm font-medium text-slate-800">
          {finished ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          ) : (
            <Loader2 className="h-4 w-4 animate-spin text-blue-600 motion-reduce:animate-none" aria-hidden="true" />
          )}
          {finished
            ? `Done: ${queued.toLocaleString()} day${queued === 1 ? "" : "s"} worked out.`
            : `${done.toLocaleString()} of ${queued.toLocaleString()} days done`}
        </p>
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label="Recalculation progress"
        >
          <div className="h-full rounded-full bg-blue-600 transition-all motion-reduce:transition-none" style={{ width: `${pct}%` }} />
        </div>
        {!finished && (
          <p className="text-xs text-slate-500">
            {live ? "Updates live." : "Updates every minute."} You can close this window; the work carries on in the background.
          </p>
        )}
      </div>

      {failed > 0 && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {failed} day{failed === 1 ? "" : "s"} could not be worked out. They are listed on the attendance page with a Try again button.
        </p>
      )}

      <div className="flex justify-end border-t border-slate-100 pt-3">
        <Button variant={finished ? "primary" : "outline"} size="sm" type="button" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
};
