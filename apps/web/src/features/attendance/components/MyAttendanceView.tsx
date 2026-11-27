import React, { useCallback, useState } from "react";
import type { AttendanceRecord, DayStatus } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { MY_DAY, useMyAttendance, type DayTarget } from "../hooks/useAttendance";
import { useAttendanceLive } from "../hooks/useAttendanceLive";
import { formatMonth, monthRange, today } from "../lib/dates";
import { AttendanceOverview } from "./AttendanceOverview";
import { AttendanceTable } from "./AttendanceTable";
import { DayCheckDialog } from "./DayCheckDialog";
import { MonthSwitcher } from "./MonthSwitcher";

const PAGE_SIZE = 31;

/** An employee's own days, one month at a time: the month at a glance, then each day. */
export const MyAttendanceView: React.FC = () => {
  const [month, setMonth] = useState(() => today());
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<DayStatus | null>(null);
  const [checking, setChecking] = useState<DayTarget | null>(null);
  const range = monthRange(month);
  const thisMonth = monthRange(today()).from === range.from;
  const live = useAttendanceLive("self");
  const query = useMyAttendance({ ...range, status, page, pageSize: PAGE_SIZE });
  const explain = useCallback((r: AttendanceRecord) => setChecking({ employeeId: MY_DAY, date: r.workDate }), []);

  return (
    <div className="space-y-5">
      <MonthSwitcher
        month={month}
        onChange={(next) => {
          setMonth(next);
          setPage(1);
        }}
      />

      <AttendanceOverview
        page={query.data}
        title={formatMonth(range.from)}
        rangeLabel={thisMonth ? "this month" : `in ${formatMonth(range.from)}`}
        selected={status}
        onSelect={(s) => {
          setStatus(s);
          setPage(1);
        }}
        audience="self"
        loading={query.isLoading}
        live={live}
      />

      {!status && query.data?.total === 0 ? null : query.isError ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMessage(query.error, "Could not load your attendance. Check your connection and try again.")}
        </p>
      ) : (
        <AttendanceTable
          records={query.data?.items ?? []}
          showEmployee={false}
          showDate
          onExplain={explain}
          pagination={{ page, pageSize: PAGE_SIZE, total: query.data?.total ?? 0, onPageChange: setPage }}
          emptyMessage={
            query.isLoading
              ? "Loading your days..."
              : status
                ? "No days with this status this month."
                : "No days yet this month. They appear after your first punch."
          }
        />
      )}

      <p className="text-xs text-slate-500">
        A day missing a check-out or a day off you were not marked for? Ask for a manual punch or leave in My Requests.
        Approved requests update these days by themselves.
      </p>

      <DayCheckDialog target={checking} onClose={() => setChecking(null)} canRecalculate={false} />
    </div>
  );
};
