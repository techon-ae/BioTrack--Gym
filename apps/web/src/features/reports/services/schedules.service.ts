import { useQuery } from "@tanstack/react-query";
import type { ScheduleDestination, ScheduleFormat, ScheduleFrequency, SchedulePeriod } from "@biometric/shared";
import { apiClient } from "@/lib/api-client";

/** What is sent to add or change a schedule. */
export interface ScheduleInput {
  name: string;
  reportKind: string;
  format: ScheduleFormat;
  frequency: ScheduleFrequency;
  weekday: number | null;
  monthDay: number | null;
  sendTime: string;
  period: SchedulePeriod;
  branchId: string | null;
  departmentId: string | null;
  groupId: string | null;
  hiddenColumns: string[];
  destination: ScheduleDestination;
  emails: string[];
  host: string | null;
  port: number | null;
  username: string | null;
  password?: string;
  directory: string | null;
  ftpSecure: boolean;
}

export interface ScheduleItem extends Omit<ScheduleInput, "password"> {
  id: string;
  hasPassword: boolean;
  hostFingerprint: string | null;
  isActive: boolean;
  lastRunAt: string | null;
  lastStatus: "SENT" | "FAILED" | null;
  lastError: string | null;
}

export interface ScheduleList {
  items: ScheduleItem[];
  emailAvailable: boolean;
  timeZone: string;
}

export const schedulesApi = {
  list: () => apiClient<ScheduleList>("/report-schedules"),
  create: (data: ScheduleInput) => apiClient<ScheduleItem>("/report-schedules", { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: ScheduleInput) =>
    apiClient<ScheduleItem>(`/report-schedules/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  setActive: (id: string, isActive: boolean) =>
    apiClient<ScheduleItem>(`/report-schedules/${id}/active`, { method: "PATCH", body: JSON.stringify({ isActive }) }),
  sendNow: (id: string) => apiClient<{ message: string }>(`/report-schedules/${id}/send`, { method: "POST" }),
  remove: (id: string) => apiClient<{ message: string }>(`/report-schedules/${id}`, { method: "DELETE" }),
};

export const schedulesKey = ["report-schedules"] as const;

export function useSchedules(enabled: boolean) {
  return useQuery({ queryKey: schedulesKey, queryFn: schedulesApi.list, enabled });
}
