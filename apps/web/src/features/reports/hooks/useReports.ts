import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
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

/** Departments and groups for the filter bar (only those the person can see). */
export function useReportOptions() {
  return useQuery({
    queryKey: ["reports", "options"] as const,
    queryFn: reportsApi.options,
    staleTime: 5 * 60_000,
  });
}

/** Downloads the current report as CSV or Excel and says if it was cut short. */
export function useReportDownload() {
  return useMutation({
    mutationFn: ({ params, format }: { params: ReportParams; format: ExportFormat }) => reportsApi.download(params, format),
    onSuccess: (truncated, { format }) =>
      truncated
        ? toast.warning(
            `The file holds the first ${(format === "pdf" ? MAX_REPORT_PDF_ROWS : MAX_REPORT_EXPORT_ROWS).toLocaleString("en-US")} rows. Narrow the dates or filters to get the rest.`
          )
        : toast.success("Report downloaded."),
    onError: (error) => toast.error(errorMessage(error, "The report could not be downloaded.")),
  });
}
