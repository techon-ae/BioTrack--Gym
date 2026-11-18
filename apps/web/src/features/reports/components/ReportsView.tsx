import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Button,
  Card,
  Download,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@biometric/ui";
import {
  MAX_REPORT_RANGE_DAYS,
  OLD_REPORT_GROUP,
  REPORT_GROUPS,
  columnsFor,
  reportDefinition,
  type ReportKind,
} from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import type { CanFn } from "../../auth/lib/permissions";
import { presetRange, rangeProblem } from "../../attendance/lib/dates";
import { useDebouncedValue, type DayTarget } from "../../attendance/hooks/useAttendance";
import { DayCheckDialog } from "../../attendance/components/DayCheckDialog";
import { datesFor, useReportFilters } from "../hooks/useReportFilters";
import { useReport, useReportDownload, useReportOptions } from "../hooks/useReports";
import { ReportFilterBar } from "./ReportFilterBar";
import { ReportsCenter, type CenterSection } from "./ReportsCenter";
import { useReportsMeta } from "../hooks/useReportsMeta";
import { ReportTable } from "./ReportTable";

const PAGE_SIZE = 50;

interface ReportsViewProps {
  can: CanFn;
  /** The branch picked in the header, if any. */
  branch: { id: string; name: string } | null;
  /** The header search: part of a name or employee code. */
  search: string;
}

/** Reports: a home that lists every report; open one, narrow it at the top, read the answer, download it. */
export const ReportsView: React.FC<ReportsViewProps> = ({ can, branch, search }) => {
  // The address says where we are: /reports (all), /reports/daily (a category), /reports/favorites,
  // or /reports/daily_time_card (that report opened).
  const { sub } = useParams<{ sub?: string }>();
  const navigate = useNavigate();
  const opened: ReportKind | null = sub && reportDefinition(sub as ReportKind) ? (sub as ReportKind) : null;
  const groupKey = sub ? (OLD_REPORT_GROUP[sub] ?? sub) : undefined;
  const section: CenterSection =
    sub === "favorites" ? "favorites" : REPORT_GROUPS.some((g) => g.key === groupKey) ? (groupKey as CenterSection) : "home";
  // The day opened from a Missing punch row, to see its punches and add the missing one.
  const [dayTarget, setDayTarget] = useState<DayTarget | null>(null);
  const canOpenDay = can("daily_attendance", "read");
  const kind: ReportKind = opened ?? "daily_time_card";
  const meta = useReportsMeta();
  const { filters, change, clear, page, setPage } = useReportFilters();
  const definition = reportDefinition(kind)!;
  const monthly = definition.period === "month";
  const options = useReportOptions();
  const download = useReportDownload();
  const searchText = useDebouncedValue((filters.search || search).trim());

  // Day reports open on today (Missing punch on yesterday) every time, also from a direct link.
  const startOn = definition.defaultRange;
  useEffect(() => {
    if (opened && startOn) change({ preset: startOn, ...presetRange(startOn) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, startOn]);

  const { from, to } = datesFor(filters, monthly);
  const problem = monthly ? null : rangeProblem(from, to, MAX_REPORT_RANGE_DAYS);
  const params = useMemo(
    () => ({
      kind,
      from,
      to,
      branchId: branch?.id ?? null,
      departmentId: filters.departmentId || null,
      groupId: filters.groupId || null,
      search: searchText || null,
    }),
    [kind, from, to, branch?.id, filters.departmentId, filters.groupId, searchText]
  );
  const report = useReport(params, page, PAGE_SIZE, opened !== null && !problem && can("reports", "read"));
  const columns = report.data?.kind === kind ? report.data.columns : columnsFor(definition, from, to);
  const filtered = Boolean(filters.search || filters.departmentId || filters.groupId || searchText);

  const open = (next: ReportKind) => {
    setPage(1);
    meta.markVisited(next);
    navigate(`/reports/${next}`);
  };

  if (opened === null) {
    return (
      <ReportsCenter
        section={section}
        onSection={(next) => navigate(next === "home" ? "/reports" : `/reports/${next}`)}
        favorites={meta.favorites}
        visited={meta.visited}
        onToggleFavorite={meta.toggleFavorite}
        onOpen={open}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="min-w-0 space-y-4">
        <Card className="space-y-4 border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <ReportFilterBar
                value={filters}
                onChange={change}
                monthly={monthly}
                options={options.data}
                branchPicked={Boolean(branch)}
                problem={problem}
              />
            </div>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0 gap-2"
                  disabled={Boolean(problem) || download.isPending || (report.data?.total ?? 0) === 0}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {download.isPending ? "Preparing..." : "Export"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="bottom" align="end" sideOffset={6}>
                <DropdownMenuItem onSelect={() => download.mutate({ params, format: "pdf" })}>PDF (.pdf)</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => download.mutate({ params, format: "xlsx" })}>Excel (.xlsx)</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => download.mutate({ params, format: "csv" })}>CSV</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {filtered && (
            <button type="button" onClick={clear} className="text-sm text-blue-700 hover:underline">
              Clear name, department and group filters
            </button>
          )}
        </Card>

        {report.isError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {errorMessage(report.error, "Could not load this report. Check your connection and try again.")}
          </p>
        ) : (
          <ReportTable
            columns={columns}
            rows={problem || report.data?.kind !== kind ? [] : (report.data?.rows ?? [])}
            grid={Boolean(definition.grid)}
            legend={definition.grid === "status"}
            rowAction={
              kind === "missing_punch" && canOpenDay
                ? (row) => (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDayTarget({ employeeId: String(row.employeeId), date: String(row.date) })}
                    >
                      Check and fix
                    </Button>
                  )
                : undefined
            }
            pagination={{ page, pageSize: PAGE_SIZE, total: problem ? 0 : (report.data?.total ?? 0), onPageChange: setPage }}
            emptyMessage={
              problem
                ? "Fix the dates above to see this report."
                : report.isLoading || report.data?.kind !== kind
                  ? "Loading report..."
                  : filtered
                    ? "Nothing matches these filters. Remove one to see more."
                    : "Nothing to report for these dates."
            }
          />
        )}
      </div>
      {canOpenDay && (
        <DayCheckDialog
          target={dayTarget}
          onClose={() => {
            setDayTarget(null);
            // A punch added there is saved as the day is recalculated; read the list again.
            report.refetch();
          }}
          canRecalculate={can("daily_attendance", "update")}
          canAddPunch={can("manual_logs", "create") && can("manual_logs", "update")}
        />
      )}
    </div>
  );
};
