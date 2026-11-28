import { API_BASE_URL, ApiError, apiClient } from "@/lib/api-client";
import type { UnscheduledTime } from "@biometric/shared";

/** The outcome of an Excel import of shift assignments. */
export interface AssignmentsImportResult {
  total: number;
  valid: number;
  saved: number;
  applied: boolean;
  errors: { row: number; message: string }[];
}

export type PeriodType = "WEEKLY" | "DAILY" | "CYCLE";
export type CycleUnit = "DAY" | "WEEK" | "MONTH";
type ShiftHoursItem = { timeTableId: string; timeTableName?: string; startTime: string; endTime: string; crossesMidnight: boolean };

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
  /** Punch windows, "HH:MM" or null for no limit. */
  checkInStart: string | null;
  checkInEnd: string | null;
  checkOutStart: string | null;
  checkOutEnd: string | null;
  /** Leaving at or after this is not early; null = the rule set's early grace. */
  leaveFrom: string | null;
  /** Minutes worked for a full day / a half day; null = the working time, and half of it. */
  fullDayMinutes: number | null;
  halfDayMinutes: number | null;
  /** Flexible hours: work fullDayMinutes any time between startTime and endTime. */
  flexible: boolean;
  clockInRequired: boolean;
  dayHoursRequired: boolean;
  clockOutRequired: boolean;
  unscheduled: UnscheduledTime | null;
  breaks: BreakItem[];
}
export interface TimeTablePayload extends BreakPayload {
  crossesMidnight: boolean;
  breakIds: string[];
  /** Empty string = no limit. */
  checkInStart: string;
  checkInEnd: string;
  checkOutStart: string;
  checkOutEnd: string;
  /** Empty = the rule set's early grace. */
  leaveFrom?: string;
  /** Null = the working time, and half of it. */
  fullDayMinutes?: number | null;
  halfDayMinutes?: number | null;
  flexible?: boolean;
  clockInRequired?: boolean;
  dayHoursRequired?: boolean;
  clockOutRequired?: boolean;
  unscheduled?: UnscheduledTime | null;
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
  /** Weekdays (0 = Sunday, as text keys) that work another timetable than the shift's own. */
  /** Cycle shifts: the round (days, weeks or months), and the hours of each working slot. */
  cycle?: { unit: CycleUnit; length: number; start: string; slots: number[] } | null;
  cycleHours?: Record<string, ShiftHoursItem>;
  dayHours?: Record<string, { timeTableId: string; timeTableName?: string; startTime: string; endTime: string; crossesMidnight: boolean }>;
}
export interface ShiftPayload {
  name: string;
  timeTableId: string;
  periodType: PeriodType;
  weeks?: number[];
  weekdays?: number[];
  /** Daily shifts: weekdays with their own timetable. An empty list clears them. */
  dayTimeTables?: { weekday: number; timeTableId: string }[];
  /** Cycle shifts. */
  cycleUnit?: CycleUnit;
  cycleLength?: number;
  cycleStart?: string;
  cycleSlots?: { slot: number; timeTableId: string }[];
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
  temporary: boolean;
}
export interface AssignmentPayload {
  shiftId: string;
  targetType: AssignTarget;
  targetIds: string[];
  startDate: string;
  endDate?: string | null;
  temporary?: boolean;
}
export interface AssignmentTargets {
  departments: { id: string; name: string }[];
  groups: { id: string; name: string }[];
}
export interface EmployeeOption {
  id: string;
  name: string;
}
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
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
  /** Other assignments at the same level that also apply (an ambiguous setup). */
  conflicts: { shiftName: string; targetType: AssignTarget; targetName: string }[];
  /** RECORDED = the locked record of a finished day; LIVE = worked out from today's settings. */
  source: "LIVE" | "RECORDED";
  recordedAt?: string;
  /** For a recorded day: two shifts at the same level applied when it was locked. */
  ambiguous?: boolean;
}

export type DayType = "WORKING" | "WEEKEND" | "HOLIDAY";

export interface PreviewParams {
  from: string;
  to: string;
  page: number;
  pageSize: number;
  branchId?: string;
  departmentId?: string;
  /** Part of a name or employee code. */
  search?: string;
  /** Only people with a working day that has no shift, or two shifts that clash. */
  attention?: boolean;
}
export interface PreviewDay {
  date: string;
  weekday: number;
}
/** One employee's day under their own rule set. */
export interface PreviewDayType {
  dayType: DayType;
  holidayName: string | null;
  /** False before the join date or after the end date: no shift is expected. */
  employed: boolean;
  /** The day is over: a missing shift is not flagged. */
  finished: boolean;
}
export interface PreviewShift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  crossesMidnight: boolean;
  /** Place in the company's shift list, so a shift keeps its colour on every page; -1 for a saved shift that no longer exists. */
  colorIndex: number;
}
export interface PreviewCell {
  shiftId: string;
  via: AssignTarget;
  /** Two assignments at the same level apply (the one that starts latest is used). */
  conflict: boolean;
  /** A finished day, shown from its saved record. */
  recorded: boolean;
}
export interface PreviewEmployee {
  employeeId: string;
  name: string;
  code: string;
  department: { id: string; name: string; branchName: string };
  /** The rule set that judges this employee's days (group, then department, then Global). */
  ruleSet: { id: string; name: string; scope: string; weekendColor: string | null } | null;
  /** Weekend, holiday or working day per date, from that rule set (locked days keep their recorded type). */
  days: PreviewDayType[];
  cells: (PreviewCell | null)[];
}
/** Counts over everyone matching the filters, not only the page shown. */
export interface PreviewSummary {
  people: number;
  /** People with at least one working day that has no shift. */
  missing: number;
  /** People with at least one working day where two shifts clash. */
  clashes: number;
  /** Per date: people scheduled to work, and people with no shift on a working day. */
  perDay: { scheduled: number; missing: number }[];
}
export interface PreviewResult {
  from: string;
  to: string;
  page: number;
  pageSize: number;
  /** People in the list (after the attention filter), for paging. */
  total: number;
  days: PreviewDay[];
  /** The shifts on this page, earliest start first. */
  shifts: PreviewShift[];
  /** Null when too many people match to count them all. */
  summary: PreviewSummary | null;
  employees: PreviewEmployee[];
}

export interface RosterDayRecord {
  date: string;
  shiftName: string | null;
  startTime: string | null;
  endTime: string | null;
  crossesMidnight: boolean | null;
  assignedVia: AssignTarget | null;
  dayType: "WORKING" | "WEEKEND" | "HOLIDAY";
  holidayName: string | null;
  conflict: boolean;
  lockedAt: string;
}
export interface RosterHistory {
  from: string;
  to: string;
  lockedThrough: string | null;
  days: RosterDayRecord[];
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

  getAssignments: (p: { page: number; pageSize: number; search?: string; targetType?: AssignTarget }) => {
    const qs = new URLSearchParams({ page: String(p.page), pageSize: String(p.pageSize) });
    if (p.search) qs.set("search", p.search);
    if (p.targetType) qs.set("targetType", p.targetType);
    return apiClient<Page<AssignmentItem>>(`/shifts/assignments?${qs.toString()}`);
  },
  searchEmployees: (q: string, limit?: number) =>
    apiClient<EmployeeOption[]>(
      `/shifts/assignments/employee-options?q=${encodeURIComponent(q)}${limit ? `&limit=${limit}` : ""}`
    ),
  getAssignmentTargets: () => apiClient<AssignmentTargets>("/shifts/assignments/targets"),
  createAssignment: (d: AssignmentPayload) =>
    apiClient<Msg>("/shifts/assignments", { method: "POST", body: json(d) }),
  /** Checks (check = true, nothing saved) or applies an Excel file of assignments. */
  importAssignments: (file: File, check: boolean) => {
    const body = new FormData();
    body.append("file", file);
    return apiClient<AssignmentsImportResult>(`/shifts/assignments/import${check ? "?check=true" : ""}`, { method: "POST", body });
  },
  /** Saves the Excel template as a file. */
  downloadAssignmentsTemplate: async () => {
    const res = await fetch(`${API_BASE_URL}/shifts/assignments/import/template`, { credentials: "include" });
    if (!res.ok) throw new ApiError("Could not download the template.", res.status);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = "shift-assignments-template.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  endAssignment: (id: string, endDate: string | null) =>
    apiClient<Msg>(`/shifts/assignments/${id}`, { method: "PATCH", body: json({ endDate }) }),
  changeAssignment: (d: { assignmentId: string; shiftId: string; effectiveDate: string }) =>
    apiClient<Msg>("/shifts/assignments/change", { method: "POST", body: json(d) }),
  getRoster: (employeeId: string, from: string, to: string) =>
    apiClient<RosterHistory>(
      `/shifts/roster?employeeId=${encodeURIComponent(employeeId)}&from=${from}&to=${to}`
    ),
  deleteAssignment: (id: string) =>
    apiClient<Msg>(`/shifts/assignments/${id}`, { method: "DELETE" }),
  resolveShift: (employeeId: string, date: string) =>
    apiClient<ResolvedShift>(
      `/shifts/assignments/resolve?employeeId=${encodeURIComponent(employeeId)}&date=${date}`
    ),

  getPreview: (p: PreviewParams) => {
    const qs = new URLSearchParams({
      from: p.from,
      to: p.to,
      page: String(p.page),
      pageSize: String(p.pageSize),
    });
    if (p.branchId) qs.set("branchId", p.branchId);
    if (p.departmentId) qs.set("departmentId", p.departmentId);
    if (p.search) qs.set("search", p.search);
    if (p.attention) qs.set("attention", "true");
    return apiClient<PreviewResult>(`/shifts/preview?${qs.toString()}`);
  },

  /** The signed-in employee's own schedule (same shape as the preview, one person). */
  getMyShifts: (from: string, to: string) =>
    apiClient<PreviewResult>(`/shifts/mine?from=${from}&to=${to}`),

  getShifts: () => apiClient<ShiftItem[]>("/shifts"),
  createShift: (d: ShiftPayload) => apiClient<Msg>("/shifts", { method: "POST", body: json(d) }),
  updateShift: (id: string, d: ShiftPayload) =>
    apiClient<Msg>(`/shifts/${id}`, { method: "PATCH", body: json(d) }),
  deleteShift: (id: string) => apiClient<Msg>(`/shifts/${id}`, { method: "DELETE" }),
};
