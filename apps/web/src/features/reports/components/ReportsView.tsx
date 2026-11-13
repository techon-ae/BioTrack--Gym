import React, { useMemo, useState } from "react";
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
  columnsFor,
  reportDefinition,
  type ReportKind,
} from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import type { CanFn } from "../../auth/lib/permissions";
import { rangeProblem } from "../../attendance/lib/dates";
import { useDebouncedValue } from "../../attendance/hooks/useAttendance";
import { datesFor, useReportFilters } from "../hooks/useReportFilters";
import { useReport, useReportDownload, useReportOptions } from "../hooks/useReports";
import { ReportFilterBar } from "./ReportFilterBar";
import { ReportPicker } from "./ReportPicker";
import { ReportTable } from "./ReportTable";

const PAGE_SIZE = 50;

interface ReportsViewProps {
  can: CanFn;
  /** The branch picked in the header, if any. */
  branch: { id: string; name: string } | null;
  /** The header search: part of a name or employee code. */
  search: string;
}

/** Reports: pick a question on the left, narrow it at the top, read the answer, download it as CSV. */
export const ReportsView: React.FC<ReportsViewProps> = ({ can, branch, search }) => {
  const [kind, setKind] = useState<ReportKind>("daily_time_card");
  const { filters, change, clear, page, setPage } = useReportFilters();
  const definition = reportDefinition(kind)!;
  const monthly = definition.period === "month";
  const options = useReportOptions();
  const download = useReportDownload();
  const searchText = useDebouncedValue((filters.search || search).trim());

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
  const report = useReport(params, page, PAGE_SIZE, !problem && can("reports", "read"));
  const columns = report.data?.kind === kind ? report.data.columns : columnsFor(definition, from, to);
  const filtered = Boolean(filters.search || filters.departmentId || filters.groupId || searchText);

  const pick = (next: ReportKind) => {
    setKind(next);
    setPage(1);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <Card className="h-fit border border-slate-200 bg-white p-3 lg:sticky lg:top-4 lg:p-4">
        <ReportPicker value={kind} onChange={pick} />
      </Card>

      <div className="min-w-0 space-y-4">
        <Card className="space-y-4 border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">{definition.label}</h2>
              <p className="max-w-2xl text-sm text-slate-600">{definition.description}</p>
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
                  {download.isPending ? "Preparing..." : "Download"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="bottom" align="end" sideOffset={6}>
                <DropdownMenuItem onSelect={() => download.mutate({ params, format: "xlsx" })}>Excel (.xlsx)</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => download.mutate({ params, format: "csv" })}>CSV</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <ReportFilterBar
            value={filters}
            onChange={change}
            monthly={monthly}
            options={options.data}
            branchPicked={Boolean(branch)}
            problem={problem}
          />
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
    </div>
  );
};
