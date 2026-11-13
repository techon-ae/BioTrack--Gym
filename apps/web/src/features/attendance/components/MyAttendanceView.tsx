import React, { useCallback, useState } from "react";
import { Button, Card, ChevronLeft, ChevronRight } from "@biometric/ui";
import type { AttendanceRecord, DayStatus } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { MY_DAY, useMyAttendance, type DayTarget } from "../hooks/useAttendance";
import { useAttendanceLive } from "../hooks/useAttendanceLive";
import { formatMonth, monthRange, shiftDays, today } from "../lib/dates";
import { AttendanceOverview } from "./AttendanceOverview";
import { AttendanceTable } from "./AttendanceTable";
import { DayCheckDialog } from "./DayCheckDialog";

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

  const go = (delta: number) => {
    // The 15th plus or minus 30 days always lands in the next or previous month.
    setMonth(shiftDays(`${range.from.slice(0, 8)}15`, delta * 30));
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <Card className="flex items-center justify-between gap-3 border border-slate-200 bg-white px-4 py-3">
        <Button variant="outline" size="sm" onClick={() => go(-1)} aria-label="Previous month">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <h2 className="text-base font-semibold text-slate-900">{formatMonth(range.from)}</h2>
        <Button variant="outline" size="sm" onClick={() => go(1)} disabled={thisMonth} aria-label="Next month">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </Card>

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
