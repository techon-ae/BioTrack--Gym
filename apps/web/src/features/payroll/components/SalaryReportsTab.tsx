import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Download,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  FilterBar,
  Input,
  SearchField,
  ToggleGroup,
  ToggleGroupItem,
} from "@biometric/ui";
import { PAYROLL_REPORTS, PAYROLL_REPORT_KINDS, payrollReportRangeProblem, type PayrollReportKind } from "@biometric/shared";
import { ReportTable } from "../../reports/components/ReportTable";
import { usePayrollReport } from "../hooks/usePayrollEntries";
import { payrollApi } from "../services/payroll.service";
import { lastMonth } from "../lib/run-format";

const PAGE_SIZE = 50;

/** Salary reports (after ZKBio Time's payroll reports): finalised months only, as saved. */
export const SalaryReportsTab: React.FC = () => {
  const [kind, setKind] = useState<PayrollReportKind>("details");
  const [from, setFrom] = useState(lastMonth);
  const [to, setTo] = useState(lastMonth);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hidden, setHidden] = useState<string[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);
  useEffect(() => setPage(1), [kind, from, to, search]);
  useEffect(() => setHidden([]), [kind]);

  const problem = payrollReportRangeProblem(from, to);
  const params = useMemo(() => ({ page, pageSize: PAGE_SIZE, search, from, to }), [page, search, from, to]);
  const report = usePayrollReport(kind, params, !problem);
  const data = report.data?.kind === kind ? report.data : undefined;
  const total = data?.total ?? 0;

  const fileItem = (format: "pdf" | "xlsx" | "csv", label: string) => (
    <DropdownMenuItem asChild>
      <a href={payrollApi.reportFileUrl(kind, params, format)} download>
        {label}
      </a>
    </DropdownMenuItem>
  );

  return (
    <div className="space-y-4">
      <ToggleGroup type="single" variant="segmented" aria-label="Salary report" value={kind} onValueChange={(v) => v && setKind(v as PayrollReportKind)}>
        {PAYROLL_REPORT_KINDS.map((k) => (
          <ToggleGroupItem key={k} value={k}>
            {PAYROLL_REPORTS[k].label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p className="text-sm text-ink-3">{PAYROLL_REPORTS[kind].description} Only finalised months are shown.</p>
      <FilterBar className="justify-start">
        <Input type="month" aria-label="From month" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} className="w-44" />
        <span className="text-sm text-ink-3">to</span>
        <Input type="month" aria-label="To month" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} className="w-44" />
        <SearchField value={searchText} onValueChange={setSearchText} placeholder="Search name or ID..." />
        <div className="ml-auto">
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" className="gap-2" disabled={Boolean(problem) || total === 0}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="bottom" align="end" sideOffset={6}>
              {fileItem("pdf", "PDF (.pdf)")}
              {fileItem("xlsx", "Excel (.xlsx)")}
              {fileItem("csv", "CSV")}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </FilterBar>
      {problem ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{problem}</p>
      ) : report.isError ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {report.error instanceof Error ? report.error.message : "Could not load the report."}
        </p>
      ) : (
        <>
          {data?.currency && <p className="text-xs text-ink-3">Amounts in {data.currency}.</p>}
          <ReportTable
            columns={data?.columns ?? []}
            rows={data?.rows ?? []}
            grid={false}
            hiddenColumns={hidden}
            onHiddenColumnsChange={setHidden}
            emptyMessage={report.isLoading ? "Loading..." : "No finalised pay in these months. Finalise a month on the Monthly pay tab first."}
            pagination={{ page, pageSize: PAGE_SIZE, total, onPageChange: setPage }}
          />
        </>
      )}
    </div>
  );
};
