import type { AttendanceSort } from "../services/attendance.service";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  MoreHorizontal,
  RefreshCw,
} from "@biometric/ui";
import { DAY_STATUS_LABEL, MAX_ATTENDANCE_RANGE_DAYS, type AttendanceRecord, type DayStatus } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import type { CanFn } from "../../auth/lib/permissions";
import {
  useAttendanceDepartments,
  useAttendanceList,
  useAttendanceQueue,
  useDebouncedValue,
  type DayTarget,
} from "../hooks/useAttendance";
import { useAttendanceLive } from "../hooks/useAttendanceLive";
import { useStoredFilters } from "../hooks/useStoredFilters";
import { RANGE_PHRASE, presetRange, rangeProblem, rangeTitle } from "../lib/dates";
import { ActiveFilters, type FilterChip } from "./ActiveFilters";
import { AttendanceFilters, emptyFilters, type FilterState } from "./AttendanceFilters";
import { AttendanceOverview } from "./AttendanceOverview";
import { AttendanceTable } from "./AttendanceTable";
import { DayCheckDialog } from "./DayCheckDialog";
import { QueueNotice } from "./QueueNotice";
import { RecalculateDialog } from "./RecalculateDialog";

const PAGE_SIZE = 25;

interface AttendanceViewProps {
  can: CanFn;
  /** The branch picked in the header, if any. */
  branch: { id: string; name: string } | null;
  /** The header search: part of a name or employee code. */
  search: string;
}

/**
 * Daily Attendance for admins, top to bottom: one filter bar (which days, who, what), what is
 * narrowing the list, how the range went (the overview is also the status filter), the days.
 */
export const AttendanceView: React.FC<AttendanceViewProps> = ({ can, branch, search }) => {
  const { filters, setFilters, sort: chosenSort, setSort } = useStoredFilters();
  const [status, setStatus] = useState<DayStatus | null>(null);
  // A dashboard card links here as ?view=today (plus status or late): apply it once, then tidy the address.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get("view") !== "today") return;
    const asked = params.get("status");
    setFilters({ ...emptyFilters(), late: params.get("late") === "1" });
    setStatus(asked && asked in DAY_STATUS_LABEL ? (asked as DayStatus) : null);
    setParams({}, { replace: true });
  }, [params, setParams, setFilters]);
  const [page, setPage] = useState(1);
  const [checking, setChecking] = useState<DayTarget | null>(null);
  const [recalcOpen, setRecalcOpen] = useState(false);
  const canRecalculate = can("daily_attendance", "update");
  const departments = useAttendanceDepartments(branch?.id ?? null);
  const problem = rangeProblem(filters.from, filters.to, MAX_ATTENDANCE_RANGE_DAYS);
  const searchText = useDebouncedValue((filters.search || search).trim());
  const singleDay = filters.from === filters.to;
  // Until someone picks a sort: by name for one day, newest day first for a range (so a person is not repeated down the page).
  const sort: AttendanceSort = chosenSort ?? (singleDay ? "name:asc" : "date:desc");

  // A new search or header branch starts again from the first page.
  const [lastContext, setLastContext] = useState(`${searchText}|${branch?.id ?? ""}`);
  if (lastContext !== `${searchText}|${branch?.id ?? ""}`) {
    setLastContext(`${searchText}|${branch?.id ?? ""}`);
    setPage(1);
  }

  const live = useAttendanceLive("team");
  const queue = useAttendanceQueue(true);
  const list = useAttendanceList(
    {
      from: filters.from,
      to: filters.to,
      status,
      branchId: branch?.id ?? null,
      departmentId: filters.departmentId || null,
      attention: filters.attention,
      late: filters.late,
      search: searchText || null,
      sort,
      page,
      pageSize: PAGE_SIZE,
    },
    { enabled: !problem, busy: (queue.data?.pending ?? 0) > 0 }
  );

  const changeFilters = (next: FilterState) => {
    setFilters(next);
    setPage(1);
  };
  const changeStatus = (next: DayStatus | null) => {
    setStatus(next);
    setPage(1);
  };
  const explain = useCallback((r: AttendanceRecord) => setChecking({ employeeId: r.employeeId, date: r.workDate }), []);
  const sortControl = useMemo(
    () => ({
      value: sort,
      onChange: (next: typeof sort) => {
        setSort(next);
        setPage(1);
      },
    }),
    [sort, setSort]
  );

  const departmentName = departments.data?.find((d) => d.value === filters.departmentId)?.label;
  const chips: FilterChip[] = [
    status && { key: "status", label: DAY_STATUS_LABEL[status], onClear: () => changeStatus(null) },
    filters.attention && { key: "attention", label: "Exceptions", onClear: () => changeFilters({ ...filters, attention: false }) },
    filters.late && { key: "late", label: "Late arrivals", onClear: () => changeFilters({ ...filters, late: false }) },
    filters.departmentId && {
      key: "dept",
      label: departmentName ?? "One department",
      onClear: () => changeFilters({ ...filters, departmentId: "" }),
    },
    filters.search.trim() && {
      key: "search",
      label: `"${filters.search.trim()}"`,
      onClear: () => changeFilters({ ...filters, search: "" }),
    },
  ].filter((c): c is FilterChip => Boolean(c));
  const clearAll = () => {
    changeFilters({ ...emptyFilters(), preset: filters.preset, from: filters.from, to: filters.to });
    changeStatus(null);
  };

  // Nothing at all for these dates: the overview card already says so, so the empty table is left out.
  const nothingYet = !problem && chips.length === 0 && !searchText && list.data?.total === 0;
  const emptyMessage = problem
    ? "Fix the dates above to see attendance."
    : list.isLoading
      ? "Loading attendance..."
      : chips.length > 0 || searchText
        ? "No days match these filters. Remove one to see more."
        : "No attendance yet. Days appear as punches arrive, and finished days are filled in each morning.";

  return (
    <div className="space-y-5">
      <div>
        <AttendanceFilters
          value={filters}
          onChange={changeFilters}
          branchId={branch?.id ?? null}
          problem={problem}
          action={
            // A repair tool, so it sits in a small menu instead of a main button.
            canRecalculate && (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="shrink-0 px-2.5" aria-label="More actions" title="More actions">
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="bottom" align="end" sideOffset={6}>
                  <DropdownMenuItem onSelect={() => setRecalcOpen(true)} className="gap-2">
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Recalculate a date range
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )
          }
        />
      </div>

      <AttendanceOverview
        page={problem ? undefined : list.data}
        title={rangeTitle(filters.from, filters.to)}
        rangeLabel={RANGE_PHRASE[filters.preset]}
        selected={status}
        onSelect={changeStatus}
        queue={queue.data}
        audience="team"
        live={live}
        loading={!problem && list.isLoading}
      />

      <QueueNotice queue={queue.data} canRetry={canRecalculate} />
      <ActiveFilters chips={chips} onClearAll={clearAll} />

      {nothingYet ? null : list.isError ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMessage(list.error, "Could not load attendance. Check your connection and try again.")}
        </p>
      ) : (
        <AttendanceTable
          records={problem ? [] : (list.data?.items ?? [])}
          showEmployee
          showDate={!singleDay}
          sort={sortControl}
          onExplain={explain}
          pagination={{ page, pageSize: PAGE_SIZE, total: problem ? 0 : (list.data?.total ?? 0), onPageChange: setPage }}
          emptyMessage={emptyMessage}
        />
      )}

      <DayCheckDialog
        target={checking}
        onClose={() => setChecking(null)}
        canRecalculate={canRecalculate}
        canAddPunch={can("manual_logs", "create") && can("manual_logs", "update")}
      />
      {canRecalculate && (
        <RecalculateDialog
          open={recalcOpen}
          onOpenChange={setRecalcOpen}
          initialRange={problem ? presetRange("today") : { from: filters.from, to: filters.to }}
          branch={branch}
        />
      )}
    </div>
  );
};
