import React, { useEffect, useMemo } from "react";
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
  Role,
  columnsFor,
  needsMember,
  reportDates,
  reportDefinition,
  reportFilters,
  type ReportKind,
} from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import type { CanFn } from "../../auth/lib/permissions";
import { useAuth } from "../../auth/hooks/useAuth";
import { ScheduledReportsButton } from "./schedules/ScheduledReportsButton";
import { presetRange, rangeProblem, today } from "@/lib/dates";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { datesFor, useReportFilters } from "../hooks/useReportFilters";
import { useReport, useReportColumns, useReportDownload, useReportOptions } from "../hooks/useReports";
import { ReportFilterBar } from "./ReportFilterBar";
import { ReportsCenter, type CenterSection } from "./ReportsCenter";
import { useReportsMeta } from "../hooks/useReportsMeta";
import { ReportTable } from "./ReportTable";
import { tr } from "@/i18n";

const PAGE_SIZE = 50;

interface ReportsViewProps {
  can: CanFn;
  /** The branch picked in the header, if any. */
  branch: { id: string; name: string } | null;
  /** The header search: part of a name or member code. */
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
  const kind: ReportKind = opened ?? "transaction";
  // Only a company admin schedules reports: a schedule sends company data outside the app.
  const canSchedule = useAuth().user?.role === Role.COMPANY_ADMIN;
  const meta = useReportsMeta();
  const { filters, change, clear, page, setPage } = useReportFilters();
  const definition = reportDefinition(kind)!;
  const monthly = definition.period === "month";
  // "As of now" reports have no dates: they are read for today.
  const asOf = definition.period === "now";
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
  const memberId = allowed.includes("member") ? filters.memberId : "";
  // A one-person report waits for a person to be picked.
  const waitingForMember = needsMember(definition) && !memberId;
  const searchText = useDebouncedValue(allowed.includes("search") ? (filters.search || search).trim() : "");

  // A report opens on its first date choice every time, also from a direct link.
  const startOn = dateChoices[0];
  useEffect(() => {
    if (opened && startOn) change({ preset: startOn, ...presetRange(startOn) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, startOn]);

  const { from, to } = asOf ? { from: today(), to: today() } : datesFor(filters, monthly);
  const problem = monthly || asOf ? null : rangeProblem(from, to, MAX_REPORT_RANGE_DAYS);
  const params = useMemo(
    () => ({
      kind,
      from,
      to,
      memberId: memberId || null,
      branchId: branch?.id ?? null,
      departmentId: departmentId || null,
      groupId: groupId || null,
      search: searchText || null,
    }),
    [kind, from, to, memberId, branch?.id, departmentId, groupId, searchText]
  );
  const report = useReport(params, page, PAGE_SIZE, opened !== null && !problem && !waitingForMember && can("reports", "read"));
  const columns = report.data?.kind === kind ? report.data.columns : columnsFor(definition);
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
                asOf={asOf}
                dates={dateChoices}
                filters={allowed}
                options={options.data}
                branchPicked={Boolean(branch)}
                problem={problem}
              />
            </div>
            {canSchedule && !needsMember(definition) && (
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
                  {download.isPending ? tr("Preparing...") : tr("Export")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="bottom" align="end" sideOffset={6}>
                <DropdownMenuItem onSelect={() => download.mutate({ params, format: "pdf", hide: hiddenColumns })}>{tr("PDF (.pdf)")}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => download.mutate({ params, format: "xlsx", hide: hiddenColumns })}>{tr("Excel (.xlsx)")}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => download.mutate({ params, format: "csv", hide: hiddenColumns })}>{tr("CSV")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {filtered && (
            <button type="button" onClick={clear} className="text-sm text-blue-700 hover:underline">
              {tr("Clear filters")}
            </button>
          )}
        </Card>

        {report.isError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {errorMessage(report.error, tr("Could not load this report. Check your connection and try again."))}
          </p>
        ) : (
          <ReportTable
            hiddenColumns={hiddenColumns}
            onHiddenColumnsChange={setHiddenColumns}
            columns={columns}
            rows={problem || waitingForMember || report.data?.kind !== kind ? [] : (report.data?.rows ?? [])}
            pagination={{ page, pageSize: PAGE_SIZE, total: problem || waitingForMember ? 0 : (report.data?.total ?? 0), onPageChange: setPage }}
            emptyMessage={
              problem
                ? tr("Fix the dates above to see this report.")
                : waitingForMember
                  ? tr("Pick a member above to see their days.")
                  : report.isLoading || report.data?.kind !== kind
                    ? tr("Loading report...")
                    : filtered
                      ? tr("Nothing matches these filters. Remove one to see more.")
                      : tr("Nothing to report for these dates.")
            }
          />
        )}
      </div>
    </div>
  );
};
