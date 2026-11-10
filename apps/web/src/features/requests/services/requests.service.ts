import { apiClient } from "@/lib/api-client";
import type {
  ComboboxOption,
} from "@biometric/ui";
import type { PendingCounts, RequestDetail, RequestInput, RequestPage, RequestStatus, RequestType } from "@biometric/shared";

export type StatusFilter = RequestStatus | "ALL";

export interface RequestListParams {
  type: RequestType;
  status: StatusFilter;
  page: number;
  pageSize: number;
}

/** What the Add form sends. Employees adding their own leave out employeeId and autoApprove. */
export type RequestPayload = Omit<RequestInput, "employeeId"> & { employeeId?: string };

const json = (data: unknown) => JSON.stringify(data);
const qs = (p: RequestListParams) =>
  `type=${p.type}&status=${p.status}&page=${p.page}&pageSize=${p.pageSize}`;

/** Drops empty fields so the API's strict validation only sees what the type uses. */
const clean = (payload: RequestPayload) =>
  Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== null && v !== undefined && v !== ""));

export const requestsApi = {
  list: (p: RequestListParams) => apiClient<RequestPage>(`/requests?${qs(p)}`),
  listMine: (p: RequestListParams) => apiClient<RequestPage>(`/requests/mine?${qs(p)}`),
  get: (id: string, mine: boolean) => apiClient<RequestDetail>(mine ? `/requests/mine/${id}` : `/requests/${id}`),
  pendingCounts: () => apiClient<PendingCounts>("/requests/pending-counts"),
  employeeOptions: (search: string) =>
    apiClient<ComboboxOption[]>(`/requests/employee-options?search=${encodeURIComponent(search)}`),
  create: (payload: RequestPayload, mine: boolean) =>
    apiClient<RequestDetail>(mine ? "/requests/mine" : "/requests", { method: "POST", body: json(clean(payload)) }),
  decide: (id: string, action: "approve" | "reject" | "revoke", note?: string) =>
    apiClient<RequestDetail>(`/requests/${id}/${action}`, { method: "POST", body: json(note ? { note } : {}) }),
};
