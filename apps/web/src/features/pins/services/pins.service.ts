import { apiClient } from "@/lib/api-client";
import type { MachineSync, PinCheck, PinsPage, UnknownPin } from "@biometric/shared";

export interface PinFilters {
  search?: string | null;
  branchId?: string | null;
  page: number;
  pageSize: number;
}

const query = (params: Record<string, string | number | null | undefined>) => {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") q.set(key, String(value));
  }
  return q.toString();
};

const json = (data: unknown) => JSON.stringify(data);

type Saved = { message: string };

export const pinsApi = {
  list: (f: PinFilters) => apiClient<PinsPage>(`/pins?${query({ ...f })}`),
  suggest: () => apiClient<{ pin: string }>("/pins/suggest"),
  check: (pin: string, opts: { employeeId?: string; branchId?: string }) =>
    apiClient<PinCheck>(`/pins/check?${query({ pin, ...opts })}`),
  change: (employeeId: string, devicePin: string) =>
    apiClient<Saved & { linkedPunches: number }>(`/pins/${employeeId}`, { method: "PATCH", body: json({ devicePin }) }),
  unknown: () => apiClient<UnknownPin[]>("/pins/unknown"),
  assign: (pin: string, employeeId: string) =>
    apiClient<Saved & { linkedPunches: number }>("/pins/unknown/assign", { method: "POST", body: json({ pin, employeeId }) }),
  machines: () => apiClient<MachineSync[]>("/pins/machines"),
  setSync: (deviceId: string, syncUsers: boolean) =>
    apiClient<Saved>(`/pins/machines/${deviceId}`, { method: "PATCH", body: json({ syncUsers }) }),
  resend: (deviceId: string) => apiClient<Saved>(`/pins/machines/${deviceId}/resend`, { method: "POST" }),
};
