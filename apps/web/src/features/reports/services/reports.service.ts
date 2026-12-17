import { API_BASE_URL, ApiError, apiClient } from "@/lib/api-client";
import type { ComboboxOption } from "@biometric/ui";
import type { ReportKind, ReportResult } from "@biometric/shared";

export type ExportFormat = "csv" | "xlsx" | "pdf";

export interface ReportParams {
  kind: ReportKind;
  from: string;
  to: string;
  /** One person, for reports about a single member. */
  memberId?: string | null;
  branchId?: string | null;
  departmentId?: string | null;
  groupId?: string | null;
  /** Part of a name or member code. */
  search?: string | null;
}

export interface ReportOptions {
  departments: ComboboxOption[];
  groups: { value: string; label: string }[];
}

const query = (params: Record<string, string | number | null | undefined>) => {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") q.set(key, String(value));
  }
  return q.toString();
};

const filterQuery = ({ kind: _kind, ...rest }: ReportParams) => rest;

export const reportsApi = {
  run: (p: ReportParams, page: number, pageSize: number) =>
    apiClient<ReportResult>(`/reports/${p.kind}?${query({ ...filterQuery(p), page, pageSize })}`),
  options: () => apiClient<ReportOptions>("/reports/options"),
  memberOptions: (search: string, page = 1, pageSize = 20) =>
    apiClient<ComboboxOption[]>(`/reports/member-options?${query({ search, page, pageSize })}`),

  /** Downloads the report as a file. Returns true when the file was cut at the row limit. */
  async download(p: ReportParams, format: ExportFormat, hide: string[] = []): Promise<boolean> {
    const response = await fetch(`${API_BASE_URL}/reports/${p.kind}/export?${query({ ...filterQuery(p), format, hide: hide.join(",") || undefined })}`, {
      credentials: "include",
    });
    if (!response.ok) {
      let message = response.statusText || "The report could not be downloaded.";
      try {
        const body = (await response.json()) as { message?: string | string[] };
        message = Array.isArray(body.message) ? body.message.join(", ") : (body.message ?? message);
      } catch {
        // Not JSON: keep the status text.
      }
      throw new ApiError(message, response.status);
    }
    const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? `${p.kind}.${format}`;
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
    return response.headers.get("X-Report-Truncated") === "true";
  },
};
