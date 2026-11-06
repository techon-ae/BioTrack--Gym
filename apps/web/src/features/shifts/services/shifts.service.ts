import { apiClient } from "@/lib/api-client";

export type PeriodType = "WEEKLY" | "DAILY";

export interface BreakItem {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
}
export interface BreakPayload {
  name: string;
  startTime: string;
  endTime: string;
}

export interface TimeTableItem {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  crossesMidnight: boolean;
  breaks: BreakItem[];
}
export interface TimeTablePayload extends BreakPayload {
  crossesMidnight: boolean;
  breakIds: string[];
}

export interface ShiftItem {
  id: string;
  name: string;
  periodType: PeriodType;
  timeTableId: string;
  timeTableName: string;
  startTime: string;
  endTime: string;
  crossesMidnight: boolean;
  weeks: number[];
  weekdays: number[];
}
export interface ShiftPayload {
  name: string;
  timeTableId: string;
  periodType: PeriodType;
  weeks?: number[];
  weekdays?: number[];
}

export type AssignTarget = "DEPARTMENT" | "GROUP" | "EMPLOYEE";

export interface AssignmentItem {
  id: string;
  shiftId: string;
  shiftName: string;
  timeTableName: string;
  periodType: PeriodType;
  targetType: AssignTarget;
  targetId: string;
  targetName: string;
  startDate: string;
  endDate: string | null;
}
export interface AssignmentPayload {
  shiftId: string;
  targetType: AssignTarget;
  targetId: string;
  startDate: string;
  endDate?: string | null;
}
export interface AssignmentTargets {
  departments: { id: string; name: string }[];
  groups: { id: string; name: string }[];
  employees: { id: string; name: string }[];
}
export interface ResolvedShift {
  date: string;
  weekday: number;
  weekOfMonth: number;
  timeZone: string;
  shift: null | {
    id: string;
    name: string;
    timeTableName: string;
    startTime: string;
    endTime: string;
    crossesMidnight: boolean;
    assignedVia: AssignTarget;
    startsAt: string;
    endsAt: string;
  };
}

type Msg = { message: string };
const json = (data: unknown) => JSON.stringify(data);

export const shiftsApi = {
  getBreaks: () => apiClient<BreakItem[]>("/shifts/breaks"),
  createBreak: (d: BreakPayload) =>
    apiClient<Msg>("/shifts/breaks", { method: "POST", body: json(d) }),
  updateBreak: (id: string, d: BreakPayload) =>
    apiClient<Msg>(`/shifts/breaks/${id}`, { method: "PATCH", body: json(d) }),
  deleteBreak: (id: string) => apiClient<Msg>(`/shifts/breaks/${id}`, { method: "DELETE" }),

  getTimeTables: () => apiClient<TimeTableItem[]>("/shifts/time-tables"),
  createTimeTable: (d: TimeTablePayload) =>
    apiClient<Msg>("/shifts/time-tables", { method: "POST", body: json(d) }),
  updateTimeTable: (id: string, d: TimeTablePayload) =>
    apiClient<Msg>(`/shifts/time-tables/${id}`, { method: "PATCH", body: json(d) }),
  deleteTimeTable: (id: string) =>
    apiClient<Msg>(`/shifts/time-tables/${id}`, { method: "DELETE" }),

  getAssignments: () => apiClient<AssignmentItem[]>("/shifts/assignments"),
  getAssignmentTargets: () => apiClient<AssignmentTargets>("/shifts/assignments/targets"),
  createAssignment: (d: AssignmentPayload) =>
    apiClient<Msg>("/shifts/assignments", { method: "POST", body: json(d) }),
  deleteAssignment: (id: string) =>
    apiClient<Msg>(`/shifts/assignments/${id}`, { method: "DELETE" }),
  resolveShift: (employeeId: string, date: string) =>
    apiClient<ResolvedShift>(
      `/shifts/assignments/resolve?employeeId=${encodeURIComponent(employeeId)}&date=${date}`
    ),

  getShifts: () => apiClient<ShiftItem[]>("/shifts"),
  createShift: (d: ShiftPayload) => apiClient<Msg>("/shifts", { method: "POST", body: json(d) }),
  updateShift: (id: string, d: ShiftPayload) =>
    apiClient<Msg>(`/shifts/${id}`, { method: "PATCH", body: json(d) }),
  deleteShift: (id: string) => apiClient<Msg>(`/shifts/${id}`, { method: "DELETE" }),
};
