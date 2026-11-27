import React, { useCallback, useState } from "react";
import type { AttendanceRecord, DayStatus } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { AttendanceOverview } from "../../attendance/components/AttendanceOverview";
import { AttendanceTable } from "../../attendance/components/AttendanceTable";
import { DayCheckDialog } from "../../attendance/components/DayCheckDialog";
import { useAttendanceList, type DayTarget } from "../../attendance/hooks/useAttendance";
import { useAttendanceLive } from "../../attendance/hooks/useAttendanceLive";
import { formatMonth, monthRange, today } from "../../attendance/lib/dates";

/** One person has at most one row a day, so a month always fits on one page. */
const MONTH_ROWS = 31;
const onePage = () => undefined;

export interface AttendanceRights {
  read: boolean;
  recalculate: boolean;
  /** Add a missed punch directly. */
  addPunch: boolean;
}

interface EmployeeAttendanceTabProps {
  employeeId: string;
  /** Any date in the month shown. */
  month: string;
  rights: AttendanceRights;
}

/** An employee's days in one month: the month at a glance, then each day. */
export const EmployeeAttendanceTab: React.FC<EmployeeAttendanceTabProps> = ({ employeeId, month, rights }) => {
  const [status, setStatus] = useState<DayStatus | null>(null);
  const [checking, setChecking] = useState<DayTarget | null>(null);
  const range = monthRange(month);
  const thisMonth = monthRange(today()).from === range.from;
  const live = useAttendanceLive("team");
  const query = useAttendanceList(
    { ...range, employeeId, status, page: 1, pageSize: MONTH_ROWS },
    { enabled: true, busy: false }
  );
  // While another person or month loads, the last answer is still held: do not show it as theirs.
  const loading = query.isLoading || query.isPlaceholderData;
  const data = loading ? undefined : query.data;
  const explain = useCallback((r: AttendanceRecord) => setChecking({ employeeId: r.employeeId, date: r.workDate }), []);

  return (
    <div className="space-y-4">
      <AttendanceOverview
        page={data}
        title={formatMonth(range.from)}
        rangeLabel={thisMonth ? "this month" : `in ${formatMonth(range.from)}`}
        selected={status}
        onSelect={setStatus}
        audience="team"
        loading={loading}
        live={live}
      />

      {query.isError ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMessage(query.error, "Could not load the attendance. Check your connection and try again.")}
        </p>
      ) : !status && data?.total === 0 ? null : (
        <AttendanceTable
          records={data?.items ?? []}
          showEmployee={false}
          showDate
          onExplain={explain}
          pagination={{ page: 1, pageSize: MONTH_ROWS, total: data?.total ?? 0, onPageChange: onePage }}
          emptyMessage={loading ? "Loading the days..." : "No days with this status this month."}
        />
      )}

      <DayCheckDialog
        target={checking}
        onClose={() => setChecking(null)}
        canRecalculate={rights.recalculate}
        canAddPunch={rights.addPunch}
      />
    </div>
  );
};
