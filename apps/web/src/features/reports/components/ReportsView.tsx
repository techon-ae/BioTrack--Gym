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
  ToggleGroup,
  ToggleGroupItem,
} from "@biometric/ui";
import {
  MAX_REPORT_RANGE_DAYS,
  OLD_REPORT_GROUP,
  REPORT_GROUPS,
  Role,
  columnsFor,
  needsEmployee,
  reportDates,
  reportDefinition,
  reportFilters,
  type ReportKind,
} from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import type { CanFn } from "../../auth/lib/permissions";
import { useAuth } from "../../auth/hooks/useAuth";
import { ScheduledReportsButton } from "./schedules/ScheduledReportsButton";
import { presetRange, rangeProblem } from "../../attendance/lib/dates";
import { useDebouncedValue, type DayTarget } from "../../attendance/hooks/useAttendance";
import { DayCheckDialog } from "../../attendance/components/DayCheckDialog";
import { datesFor, useReportFilters } from "../hooks/useReportFilters";
import { useReport, useReportColumns, useReportDownload, useReportOptions } from "../hooks/useReports";
import { ReportFilterBar } from "./ReportFilterBar";
import { ReportsCenter, type CenterSection } from "./ReportsCenter";
import { useReportsMeta } from "../hooks/useReportsMeta";
import { EmployeeCalendar } from "./EmployeeCalendar";
import { ReportSummary } from "./ReportSummary";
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
  // One person's month: shown as a calendar, or the same days as a list.
  const [historyView, setHistoryView] = useState<"calendar" | "list">("calendar");
  const kind: ReportKind = opened ?? "daily_time_card";
  // Only a company admin schedules reports: a schedule sends company data outside the app.
  const canSchedule = useAuth().user?.role === Role.COMPANY_ADMIN;
  const meta = useReportsMeta();
  const { filters, change, clear, page, setPage } = useReportFilters();
  const definition = reportDefinition(kind)!;
  const monthly = definition.period === "month";
  const options = useReportOptions();
  const download = useReportDownload();
  // Hidden columns per report, kept in this browser; the files are made with the same columns.
  const [hiddenColumns, setHiddenColumns] = useReportColumns(kind);
  // Each report offers its own date choices and "who" filters. A filter it does not offer is not
  // sent either, so a name typed in another report cannot narrow this one out of sight.
  const dateChoices = reportDates(definition);
  const allowed = reportFilters(definition);
  const departmentId = allowed.includes("department") ? filters.departmentId : "";
  const groupId = allowed.includes("group") ? filters.groupId : "";
  const employeeId = allowed.includes("employee") ? filters.employeeId : "";
  // A one-person report waits for a person to be picked.
  const waitingForEmployee = needsEmployee(definition) && !employeeId;
  const searchText = useDebouncedValue(allowed.includes("search") ? (filters.search || search).trim() : "");

  // A report opens on its first date choice every time (today for day reports, this month for
  // totals, yesterday for Missing punch), also from a direct link.
  const startOn = dateChoices[0];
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
      employeeId: employeeId || null,
      branchId: branch?.id ?? null,
      departmentId: departmentId || null,
      groupId: groupId || null,
      search: searchText || null,
    }),
    [kind, from, to, employeeId, branch?.id, departmentId, groupId, searchText]
  );
  const report = useReport(params, page, PAGE_SIZE, opened !== null && !problem && !waitingForEmployee && can("reports", "read"));
  const columns = report.data?.kind === kind ? report.data.columns : columnsFor(definition, from, to);
  const filtered = Boolean(departmentId || groupId || searchText);

  const open = (next: ReportKind) => {
    setPage(1);
    meta.markVisited(next);
    navigate(`/reports/${next}`);
  };

  if (opened === null) {
    return (
      <div className="space-y-4">
        {canSchedule && (
          <div className="flex justify-end">
            <ScheduledReportsButton />
          </div>
        )}
        <ReportsCenter
          section={section}
          onSection={(next) => navigate(next === "home" ? "/reports" : `/reports/${next}`)}
          favorites={meta.favorites}
          visited={meta.visited}
          onToggleFavorite={meta.toggleFavorite}
          onOpen={open}
        />
      </div>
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
                dates={dateChoices}
                filters={allowed}
                options={options.data}
                branchPicked={Boolean(branch)}
                problem={problem}
              />
            </div>
            {canSchedule && !needsEmployee(definition) && (
              <ScheduledReportsButton
                preset={{ kind, name: definition.label, branchId: branch?.id, departmentId, groupId }}
              />
            )}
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
                <DropdownMenuItem onSelect={() => download.mutate({ params, format: "pdf", hide: hiddenColumns })}>PDF (.pdf)</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => download.mutate({ params, format: "xlsx", hide: hiddenColumns })}>Excel (.xlsx)</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => download.mutate({ params, format: "csv", hide: hiddenColumns })}>CSV</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {filtered && (
            <button type="button" onClick={clear} className="text-sm text-blue-700 hover:underline">
              Clear filters
            </button>
          )}
        </Card>

        {report.isError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {errorMessage(report.error, "Could not load this report. Check your connection and try again.")}
          </p>
        ) : (
          <>
            {kind === "employee_history" && report.data?.kind === kind && report.data.summary && !waitingForEmployee && (
              <ReportSummary items={report.data.summary} />
            )}
            {kind === "employee_history" && !waitingForEmployee && (
              <div className="flex justify-end">
                <ToggleGroup type="single" variant="segmented" value={historyView} onValueChange={(v) => v && setHistoryView(v as "calendar" | "list")}>
                  <ToggleGroupItem value="calendar">Calendar</ToggleGroupItem>
                  <ToggleGroupItem value="list">List</ToggleGroupItem>
                </ToggleGroup>
              </div>
            )}
            {kind === "employee_history" && historyView === "calendar" && !waitingForEmployee ? (
              report.data?.kind === kind && !report.isFetching ? (
                <EmployeeCalendar
                  from={from}
                  rows={report.data.rows}
                  onOpenDay={canOpenDay ? (date) => setDayTarget({ employeeId, date }) : undefined}
                />
              ) : (
                <p className="rounded-3xl bg-white px-4 py-10 text-center text-sm text-ink-2 shadow-card">Loading report...</p>
              )
            ) : (
          <ReportTable
            hiddenColumns={hiddenColumns}
            onHiddenColumnsChange={setHiddenColumns}
            columns={columns}
            rows={problem || waitingForEmployee || report.data?.kind !== kind ? [] : (report.data?.rows ?? [])}
            grid={Boolean(definition.grid)}
            legend={Boolean(definition.grid)}
            rowAction={
              canOpenDay && kind === "missing_punch"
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
                : canOpenDay && kind === "employee_history"
                  ? (row) => (
                      <Button type="button" variant="outline" size="sm" onClick={() => setDayTarget({ employeeId, date: String(row.date) })}>
                        Check day
                      </Button>
                    )
                  : undefined
            }
            pagination={{ page, pageSize: PAGE_SIZE, total: problem || waitingForEmployee ? 0 : (report.data?.total ?? 0), onPageChange: setPage }}
            emptyMessage={
              problem
                ? "Fix the dates above to see this report."
                : waitingForEmployee
                  ? "Pick an employee above to see their days."
                  : report.isLoading || report.data?.kind !== kind
                    ? "Loading report..."
                    : filtered
                      ? "Nothing matches these filters. Remove one to see more."
                      : "Nothing to report for these dates."
            }
          />
            )}
          </>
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
