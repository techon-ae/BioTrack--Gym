import React from "react";
import { AlertTriangle, Button, RefreshCw } from "@biometric/ui";
import type { AttendanceQueueStatus } from "@biometric/shared";
import { useAttendanceMutations } from "../hooks/useAttendance";
import { formatDay } from "../lib/dates";

/**
 * Days that keep failing to be worked out (rare). Work still in progress is shown in the
 * overview card instead, so this stays hidden unless something needs attention.
 * People who may recalculate get a Try again button per day.
 */
export const QueueNotice: React.FC<{ queue: AttendanceQueueStatus | undefined; canRetry: boolean }> = ({ queue, canRetry }) => {
  const { retryDay } = useAttendanceMutations();
  const failed = queue?.failedCount ?? 0;
  if (!queue || failed === 0) return null;
  const retrying = retryDay.isPending ? retryDay.variables : null;
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
      <p className="flex items-center gap-2 font-medium">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        {failed} day{failed === 1 ? "" : "s"} could not be worked out. They are retried automatically.
      </p>
      <ul className="mt-2 space-y-1.5 text-xs text-amber-800">
        {queue.failed.slice(0, 5).map((f) => (
          <li key={`${f.employeeId}-${f.workDate}`} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 break-words">
              {f.employeeName}, {formatDay(f.workDate)}: {f.lastError}
            </span>
            {canRetry && (
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 bg-white px-2 text-xs"
                isLoading={retrying?.employeeId === f.employeeId && retrying?.date === f.workDate}
                disabled={retryDay.isPending}
                onClick={() => retryDay.mutate({ employeeId: f.employeeId, date: f.workDate })}
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Try again
              </Button>
            )}
          </li>
        ))}
        {failed > 5 && <li>and {failed - 5} more.</li>}
      </ul>
    </div>
  );
};
