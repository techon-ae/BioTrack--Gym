import { apiClient } from "@/lib/api-client";
import type { ComboboxOption } from "@biometric/ui";
import type { AttendanceLock, AttendancePage, AttendanceQueueStatus, DayCheck, DayStatus } from "@biometric/shared";

export interface AttendanceFilters {
  from: string;
  to: string;
  status?: DayStatus | null;
  employeeId?: string | null;
  branchId?: string | null;
  departmentId?: string | null;
  /** Only absent, missing check-out, late or left-early days. */
  attention?: boolean;
  /** Only days the person arrived late. */
  late?: boolean;
  /** e.g. "in:desc" (see AttendanceSort). */
  sort?: AttendanceSort | null;
  /** Part of a name or employee code. */
  search?: string | null;
  page: number;
  pageSize: number;
}

export type AttendanceSort = `${"date" | "name" | "in" | "worked"}:${"asc" | "desc"}`;

export interface RecalculatePayload {
  from: string;
  to: string;
  employeeId?: string;
  branchId?: string;
  departmentId?: string;
  /** Only count the days, queue nothing. */
  dryRun?: boolean;
}

const query = (params: Record<string, string | number | null | undefined>) => {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") q.set(key, String(value));
  }
  return q.toString();
};

const json = (data: unknown) => JSON.stringify(data);

export const attendanceApi = {
  lock: () => apiClient<AttendanceLock>("/attendance/lock"),
  setLock: (lockDay: number | null) => apiClient<AttendanceLock>("/attendance/lock", { method: "PUT", body: JSON.stringify({ lockDay }) }),
  list: (f: AttendanceFilters) =>
    apiClient<AttendancePage>(`/attendance?${query({ ...f, attention: f.attention ? "true" : null, late: f.late ? "true" : null })}`),
  departments: (branchId?: string | null) =>
    apiClient<ComboboxOption[]>(`/attendance/departments?${query({ branchId })}`),
  mine: (f: Pick<AttendanceFilters, "from" | "to" | "status" | "page" | "pageSize">) =>
    apiClient<AttendancePage>(`/attendance/mine?${query({ ...f })}`),
  day: (employeeId: string, date: string) => apiClient<DayCheck>(`/attendance/day?${query({ employeeId, date })}`),
  myDay: (date: string) => apiClient<DayCheck>(`/attendance/mine/day?${query({ date })}`),
  queue: () => apiClient<AttendanceQueueStatus>("/attendance/queue"),
  employeeOptions: (search: string) =>
    apiClient<ComboboxOption[]>(`/attendance/employee-options?${query({ search })}`),
  recalculateDay: (employeeId: string, date: string) =>
    apiClient<DayCheck>("/attendance/day/recalculate", { method: "POST", body: json({ employeeId, date }) }),
  recalculate: (payload: RecalculatePayload) =>
    apiClient<{ queued: number; dryRun: boolean }>("/attendance/recalculate", { method: "POST", body: json(payload) }),
};
