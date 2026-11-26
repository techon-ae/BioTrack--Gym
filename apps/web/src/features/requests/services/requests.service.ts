import { apiClient } from "@/lib/api-client";
import type {
  ComboboxOption,
} from "@biometric/ui";
import type { ApprovalSettings, PendingCounts, RequestDetail, RequestInput, RequestPage, RequestStatus, RequestType } from "@biometric/shared";

export type StatusFilter = RequestStatus | "ALL";

export interface RequestListParams {
  /** Left out: every type the person can read. */
  type?: RequestType;
  status: StatusFilter;
  page: number;
  pageSize: number;
  /** Leave kind, name/code text and a date range: only sent by the Employee Leave page. */
  leaveType?: string;
  search?: string;
  from?: string;
  to?: string;
}

/** What the Add form sends. Employees adding their own leave out employeeId and autoApprove. */
export type RequestPayload = Omit<RequestInput, "employeeId"> & { employeeId?: string };

const json = (data: unknown) => JSON.stringify(data);
const qs = (p: RequestListParams) => {
  const q = new URLSearchParams({ status: p.status, page: String(p.page), pageSize: String(p.pageSize) });
  for (const k of ["type", "leaveType", "search", "from", "to"] as const) if (p[k]) q.set(k, p[k] as string);
  return q.toString();
};

/** Drops empty fields so the API's strict validation only sees what the type uses. */
const clean = (payload: RequestPayload) =>
  Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== null && v !== undefined && v !== ""));

export const requestsApi = {
  settings: () => apiClient<ApprovalSettings>("/requests/settings"),
  saveSettings: (s: ApprovalSettings) => apiClient<ApprovalSettings>("/requests/settings", { method: "PUT", body: json(s) }),
  list: (p: RequestListParams) => apiClient<RequestPage>(`/requests?${qs(p)}`),
  listMine: (p: RequestListParams) => apiClient<RequestPage>(`/requests/mine?${qs(p)}`),
  get: (id: string, mine: boolean) => apiClient<RequestDetail>(mine ? `/requests/mine/${id}` : `/requests/${id}`),
  pendingCounts: () => apiClient<PendingCounts>("/requests/pending-counts"),
  employeeOptions: (search: string, limit?: number) =>
    apiClient<ComboboxOption[]>(
      `/requests/employee-options?search=${encodeURIComponent(search)}${limit ? `&limit=${limit}` : ""}`
    ),
  create: (payload: RequestPayload, mine: boolean) =>
    apiClient<RequestDetail>(mine ? "/requests/mine" : "/requests", { method: "POST", body: json(clean(payload)) }),
  decide: (id: string, action: "approve" | "reject" | "revoke", note?: string) =>
    apiClient<RequestDetail>(`/requests/${id}/${action}`, { method: "POST", body: json(note ? { note } : {}) }),
};
