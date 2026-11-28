/**
 * Approvals: manual logs, leave, overtime and training (pure functions, no database).
 *
 * All four share one life: add (PENDING, or APPROVED with auto approve), then
 * approve or reject while PENDING, and revoke once APPROVED. Times typed by a person
 * are wall-clock times in the employee's branch time zone ("YYYY-MM-DDTHH:mm");
 * the API converts them to UTC.
 */
import type { PunchState, RequestAction, RequestStatus, RequestType } from "./enums.ts";
import type { ModuleKey } from "./permissions.ts";

// ── Labels and rights ───────────────────────────────────────────────

/** The permission module that guards each request type. */
export const REQUEST_MODULE: Record<RequestType, ModuleKey> = {
  MANUAL_LOG: "manual_logs",
  LEAVE: "leave_requests",
  OVERTIME: "overtime_requests",
  TRAINING: "training_requests",
  SHIFT_CHANGE: "shift_change_requests",
};

export const REQUEST_TYPE_LABEL: Record<RequestType, string> = {
  MANUAL_LOG: "Manual log",
  LEAVE: "Leave",
  OVERTIME: "Overtime",
  TRAINING: "Training",
  SHIFT_CHANGE: "Shift change",
};

/** Asked for as whole days (a first and a last day), not as times. */
export const isWholeDayRequest = (type: RequestType): boolean => type === "LEAVE" || type === "SHIFT_CHANGE";

/** Punch states a manual log may record (UNKNOWN is for devices only). */
/** Kinds of leave a leave request can be. */
export const LEAVE_TYPES = ["SICK", "CASUAL", "ANNUAL", "MEETING", "DAY_OFF", "MATERNITY", "PARENTAL", "UNPAID", "OTHER"] as const;
export type BuiltInLeaveType = (typeof LEAVE_TYPES)[number];
/** A built-in code, or the name of a leave type the company added itself (stored as it is written). */
export type LeaveType = BuiltInLeaveType | (string & {});
export const MAX_LEAVE_TYPE_LENGTH = 20;
export const LEAVE_TYPE_LABEL: Record<BuiltInLeaveType, string> = {
  SICK: "Sick leave",
  CASUAL: "Casual leave",
  ANNUAL: "Annual leave",
  MEETING: "Meeting",
  DAY_OFF: "Day off",
  MATERNITY: "Maternity leave",
  PARENTAL: "Parental leave",
  UNPAID: "Unpaid leave",
  OTHER: "Other",
};

/** What to show for a leave type: the built-in label, or a company's own name. */
export const leaveTypeLabel = (type: LeaveType): string => (LEAVE_TYPE_LABEL as Record<string, string>)[type] ?? type;

/** Why a company cannot add a leave type with this name, or null. `existing`: names it already has. */
export function leaveTypeNameProblem(name: string, existing: readonly string[] = []): string | null {
  const value = name.trim();
  if (value.length < 2 || value.length > MAX_LEAVE_TYPE_LENGTH) return `Use 2 to ${MAX_LEAVE_TYPE_LENGTH} characters.`;
  const lower = value.toLowerCase();
  const taken = [...LEAVE_TYPES, ...Object.values(LEAVE_TYPE_LABEL), ...existing].some((n) => n.toLowerCase() === lower);
  return taken ? "There is already a leave type with this name." : null;
}

export const MANUAL_PUNCH_STATES: PunchState[] = ["CHECK_IN", "CHECK_OUT", "BREAK_OUT", "BREAK_IN", "OT_IN", "OT_OUT"];

export const MAX_LEAVE_DAYS = 366;
export const MAX_OVERTIME_HOURS = 24;
export const MAX_TRAINING_DAYS = 31;
export const MAX_SHIFT_CHANGE_DAYS = 62;
export const MAX_REASON_LENGTH = 500;

// ── Types ───────────────────────────────────────────────────────────

/** What a person fills in. Only the fields of the chosen type are used. */
export interface RequestInput {
  type: RequestType;
  employeeId: string;
  /** Manual log: "YYYY-MM-DDTHH:mm" in the branch time zone. */
  punchTime?: string | null;
  punchState?: PunchState | null;
  /** Leave and shift change: whole days, "YYYY-MM-DD", both included. */
  startDate?: string | null;
  endDate?: string | null;
  /** Leave: which kind. */
  leaveType?: LeaveType | null;
  /** Shift change: the shift asked for. */
  shiftId?: string | null;
  /** Overtime and training: "YYYY-MM-DDTHH:mm" in the branch time zone. */
  startAt?: string | null;
  endAt?: string | null;
  reason?: string | null;
  autoApprove?: boolean;
}

export interface RequestItem {
  id: string;
  type: RequestType;
  status: RequestStatus;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  branchName: string | null;
  departmentName: string | null;
  /** Branch time zone, so times can be shown as the employee's local time. */
  timezone: string;
  punchTime: string | null;
  punchState: PunchState | null;
  startAt: string | null;
  endAt: string | null;
  /** Leave only: which kind (null for older requests). */
  leaveType: LeaveType | null;
  /** Shift change only: the shift asked for (null when it has since been deleted). */
  shiftId: string | null;
  shiftName: string | null;
  reason: string | null;
  autoApproved: boolean;
  createdAt: string;
  createdByName: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  /** Two-step approval: when and by whom the manager approved (still PENDING for HR). */
  managerApprovedAt: string | null;
  managerApprovedByName: string | null;
}

/** Company setting for approvals. */
export interface ApprovalSettings {
  /** Manager first, then HR. Off: one approval decides. */
  twoStepApproval: boolean;
  /** Email approvers about waiting requests and the employee about the decision. */
  requestEmails: boolean;
  /** The server can send email (SMTP is set up). */
  emailAvailable: boolean;
}

/**
 * Which step an approval is under two-step approval (manager first, then HR):
 * a Manager gives the first step; anyone else with the approve right gives the final one after it.
 * A company admin may give the final approval straight away (for people with no manager).
 */
export function approvalStep(o: {
  twoStep: boolean;
  actorRole: string;
  actorId: string;
  managerApprovedBy: string | null;
}): { step: "MANAGER" | "FINAL" } | { refused: string } {
  if (!o.twoStep) return { step: "FINAL" };
  if (o.actorRole === "MANAGER") {
    return o.managerApprovedBy ? { refused: "The manager has already approved this request; HR gives the final approval." } : { step: "MANAGER" };
  }
  if (!o.managerApprovedBy && o.actorRole !== "COMPANY_ADMIN") return { refused: "This request waits for the manager's approval first." };
  if (o.managerApprovedBy === o.actorId) return { refused: "The final approval must come from someone other than the manager who approved it." };
  return { step: "FINAL" };
}

export interface RequestHistoryItem {
  id: string;
  action: RequestAction;
  byName: string | null;
  note: string | null;
  createdAt: string;
}

export interface RequestDetail extends RequestItem {
  history: RequestHistoryItem[];
}

export interface RequestPage {
  items: RequestItem[];
  total: number;
  page: number;
  pageSize: number;
}

/** Pending request counts per type, for tab and sidebar badges. */
export type PendingCounts = Record<RequestType, number>;

// ── Checks ──────────────────────────────────────────────────────────

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** A real calendar date (rejects 2026-02-31). */
export function isRealDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** A real local date and time ("YYYY-MM-DDTHH:mm"). */
export function isRealDateTime(value: string): boolean {
  if (!DATE_TIME.test(value)) return false;
  const [h, mi] = value.slice(11).split(":").map(Number);
  return isRealDate(value.slice(0, 10)) && h <= 23 && mi <= 59;
}

/** Whole days between two "YYYY-MM-DD" dates (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

const minutesBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}:00Z`) - Date.parse(`${a}:00Z`)) / 60_000);

/** Plain-English problems with a request; empty when it can be saved. Mirrors the DB checks. */
export function validateRequest(input: RequestInput): string[] {
  const errors: string[] = [];
  if (!input.employeeId) errors.push("Choose an employee.");
  if ((input.reason ?? "").length > MAX_REASON_LENGTH) {
    errors.push(`Keep the reason under ${MAX_REASON_LENGTH} characters.`);
  }

  if (input.type === "MANUAL_LOG") {
    if (!input.punchTime || !isRealDateTime(input.punchTime)) errors.push("Enter the date and time of the missed punch.");
    if (!input.punchState || !MANUAL_PUNCH_STATES.includes(input.punchState)) {
      errors.push("Choose whether it was a check in, check out or break.");
    }
    return errors;
  }

  if (isWholeDayRequest(input.type)) {
    const { startDate, endDate } = input;
    const leave = input.type === "LEAVE";
    const longest = leave ? MAX_LEAVE_DAYS : MAX_SHIFT_CHANGE_DAYS;
    if (!leave && !input.shiftId) errors.push("Choose the shift to work.");
    if (!startDate || !isRealDate(startDate) || !endDate || !isRealDate(endDate)) {
      errors.push(`Enter the first and last day of the ${leave ? "leave" : "shift change"}.`);
    } else if (endDate < startDate) {
      errors.push("The last day cannot be before the first day.");
    } else if (daysBetween(startDate, endDate) + 1 > longest) {
      errors.push(`${leave ? "Leave" : "A shift change"} can be at most ${longest} days.`);
    }
    return errors;
  }

  const { startAt, endAt } = input;
  if (!startAt || !isRealDateTime(startAt) || !endAt || !isRealDateTime(endAt)) {
    errors.push("Enter when it starts and when it ends.");
  } else if (endAt <= startAt) {
    errors.push("The end must be after the start.");
  } else if (input.type === "OVERTIME" && minutesBetween(startAt, endAt) > MAX_OVERTIME_HOURS * 60) {
    errors.push(`Overtime can be at most ${MAX_OVERTIME_HOURS} hours in one request.`);
  } else if (input.type === "TRAINING" && daysBetween(startAt.slice(0, 10), endAt.slice(0, 10)) + 1 > MAX_TRAINING_DAYS) {
    errors.push(`Training can be at most ${MAX_TRAINING_DAYS} days in one request.`);
  }
  return errors;
}

// ── Days a request touches ──────────────────────────────────────────

/** Every date from `first` to `last`, both included. */
export function dateRange(first: string, last: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${first}T00:00:00Z`); t <= Date.parse(`${last}T00:00:00Z`); t += 86_400_000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

/**
 * The local work dates a (valid) request affects, so those days can be recalculated.
 * An overtime or training range that ends exactly at midnight does not touch the next day.
 */
export function requestWorkDates(input: RequestInput): string[] {
  if (input.type === "MANUAL_LOG") return input.punchTime ? [input.punchTime.slice(0, 10)] : [];
  if (isWholeDayRequest(input.type)) {
    return input.startDate && input.endDate ? dateRange(input.startDate, input.endDate) : [];
  }
  if (!input.startAt || !input.endAt) return [];
  const first = input.startAt.slice(0, 10);
  let last = input.endAt.slice(0, 10);
  if (input.endAt.endsWith("T00:00") && last > first) {
    last = new Date(Date.parse(`${last}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  }
  return dateRange(first, last);
}

/** A UTC instant as "YYYY-MM-DDTHH:mm" wall-clock time in `timeZone`. */
export function toLocalDateTime(at: Date | string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(typeof at === "string" ? new Date(at) : at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/**
 * The person-facing shape of a stored request (UTC instants back to branch wall-clock
 * time). Leave is stored as midnight to the midnight after its last day.
 */
export function storedToInput(
  r: { type: RequestType; employeeId: string; punchTime: Date | string | null; punchState: PunchState | null; startAt: Date | string | null; endAt: Date | string | null },
  timeZone: string
): RequestInput {
  const local = (v: Date | string | null) => (v ? toLocalDateTime(v, timeZone) : null);
  if (r.type === "MANUAL_LOG") return { type: r.type, employeeId: r.employeeId, punchTime: local(r.punchTime), punchState: r.punchState };
  if (isWholeDayRequest(r.type)) {
    const end = local(r.endAt);
    const lastDay = end ? new Date(Date.parse(`${end.slice(0, 10)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : null;
    return { type: r.type, employeeId: r.employeeId, startDate: local(r.startAt)?.slice(0, 10) ?? null, endDate: lastDay };
  }
  return { type: r.type, employeeId: r.employeeId, startAt: local(r.startAt), endAt: local(r.endAt) };
}

/** The day after a "YYYY-MM-DD" date, used as the (exclusive) end of a leave. */
export function nextDay(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

// ── Which actions a status allows ───────────────────────────────────

export const canDecide = (status: RequestStatus) => status === "PENDING";
export const canRevoke = (status: RequestStatus) => status === "APPROVED";
