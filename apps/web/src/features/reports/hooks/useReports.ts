import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useDebouncedValue } from "../../attendance/hooks/useAttendance";
import { toast } from "@biometric/ui";
import { MAX_REPORT_EXPORT_ROWS, MAX_REPORT_PDF_ROWS } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { reportsApi, type ExportFormat, type ReportParams } from "../services/reports.service";

/** One page of the chosen report. Reports are read on demand, so there is no polling. */
export function useReport(params: ReportParams, page: number, pageSize: number, enabled: boolean) {
  return useQuery({
    queryKey: ["reports", "run", params, page, pageSize] as const,
    queryFn: () => reportsApi.run(params, page, pageSize),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

/** Employee picker for one-person reports: searches as the person types (debounced). */
export function useReportEmployeeSearch() {
  const [text, setText] = useState("");
  const debounced = useDebouncedValue(text.trim());
  const query = useQuery({
    queryKey: ["reports", "employee-options", debounced] as const,
    queryFn: () => reportsApi.employeeOptions(debounced),
    staleTime: 30_000,
  });
  return { results: query.data ?? [], isLoading: query.isFetching, onSearchChange: setText };
}

/** Departments and groups for the filter bar (only those the person can see). */
export function useReportOptions() {
  return useQuery({
    queryKey: ["reports", "options"] as const,
    queryFn: reportsApi.options,
    staleTime: 5 * 60_000,
  });
}

/** Downloads the current report as CSV or Excel and says if it was cut short. */
const HIDDEN_KEY = "biometric-report-hidden-columns:";

export function readHiddenColumns(kind: string): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(HIDDEN_KEY + kind) ?? "[]");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** Columns hidden in one report, remembered in this browser. */
export function useReportColumns(kind: string): [string[], (hidden: string[]) => void] {
  const [state, setState] = useState<{ kind: string; hidden: string[] }>(() => ({ kind, hidden: readHiddenColumns(kind) }));
  // Opening another report reads that report's own choice.
  const hidden = state.kind === kind ? state.hidden : readHiddenColumns(kind);
  const set = (next: string[]) => {
    setState({ kind, hidden: next });
    try {
      window.localStorage.setItem(HIDDEN_KEY + kind, JSON.stringify(next));
    } catch {
      // Storage blocked: kept until the page is left.
    }
  };
  return [hidden, set];
}

export function useReportDownload() {
  return useMutation({
    mutationFn: ({ params, format, hide }: { params: ReportParams; format: ExportFormat; hide?: string[] }) => reportsApi.download(params, format, hide),
    onSuccess: (truncated, { format }) =>
      truncated
        ? toast.warning(
            `The file holds the first ${(format === "pdf" ? MAX_REPORT_PDF_ROWS : MAX_REPORT_EXPORT_ROWS).toLocaleString("en-US")} rows. Narrow the dates or filters to get the rest.`
          )
        : toast.success("Report downloaded."),
    onError: (error) => toast.error(errorMessage(error, "The report could not be downloaded.")),
  });
}
