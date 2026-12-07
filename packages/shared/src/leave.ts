/**
 * Leave allowances and balances (pure functions, no database).
 *
 * A company gives each leave type a number of days per calendar year, all of it on 1 January.
 * Someone who joins or leaves during the year gets the share of the year they are employed,
 * rounded to the nearest half day. HR can add or take away days for one person and one year
 * (an adjustment, for example days carried over). Days taken are the saved LEAVE days of
 * that type, so weekends and holidays inside a leave never count.
 */
import type { LeaveType } from "./requests.ts";

export const MAX_LEAVE_DAYS_PER_YEAR = 366;

/** One leave type's yearly allowance for the company. Null days: no limit is tracked. */
export interface LeavePolicy {
  leaveType: LeaveType;
  daysPerYear: number | null;
  isPaid: boolean;
}

/** The built-in type that is never paid. */
export const ALWAYS_UNPAID_LEAVE_TYPE: LeaveType = "UNPAID";

/**
 * Whether leave of this type is paid. `stored` is the company's setting (null or undefined: not set).
 * Unpaid leave is never paid; every other type is paid unless the company switched that off.
 */
export function isPaidLeave(type: LeaveType, stored?: boolean | null): boolean {
  return type !== ALWAYS_UNPAID_LEAVE_TYPE && (stored ?? true);
}

/** One person's position for one leave type and year. */
export interface LeaveBalance {
  leaveType: LeaveType;
  /** Allowance for the share of the year employed. Null when the type has no allowance. */
  entitled: number | null;
  /** Days added (or taken away) by HR for this year. */
  adjusted: number;
  /** Saved LEAVE days of this type in the year. */
  taken: number;
  /** Working days of approved leave not taken yet. */
  booked: number;
  /** Working days of leave requests still waiting for approval. */
  pending: number;
  /** entitled + adjusted - taken. Null when the type has no allowance. */
  remaining: number | null;
  /** What can still be asked for: remaining - booked - pending, never below 0. Null without an allowance. */
  available: number | null;
}

export interface LeaveBalanceRow {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  branchName: string | null;
  departmentName: string | null;
  balances: LeaveBalance[];
}

export interface LeaveBalancePage {
  year: number;
  items: LeaveBalanceRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LeaveAdjustmentInput {
  employeeId: string;
  leaveType: LeaveType;
  year: number;
  /** Positive adds days, negative takes them away. Halves allowed. */
  days: number;
  reason: string;
}

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const dayOfYear = (date: string): number => {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86_400_000) + 1;
};

/** Days of `year` inside the employment dates ("YYYY-MM-DD", inclusive; null = open). */
export function employedDaysInYear(year: number, joinDate: string | null, endDate: string | null): number {
  const total = isLeapYear(year) ? 366 : 365;
  const from = joinDate && joinDate > `${year}-01-01` ? (joinDate > `${year}-12-31` ? total + 1 : dayOfYear(joinDate)) : 1;
  const to = endDate && endDate < `${year}-12-31` ? (endDate < `${year}-01-01` ? 0 : dayOfYear(endDate)) : total;
  return Math.max(0, to - from + 1);
}

/** Rounds to the nearest half day. */
export const toHalfDays = (days: number): number => Math.round(days * 2) / 2;

/** The allowance for the share of the year someone is employed, to the nearest half day. */
export function entitlement(daysPerYear: number, year: number, joinDate: string | null, endDate: string | null): number {
  const total = isLeapYear(year) ? 366 : 365;
  return toHalfDays((daysPerYear * employedDaysInYear(year, joinDate, endDate)) / total);
}

export function balanceFor(
  policy: Pick<LeavePolicy, "leaveType" | "daysPerYear"> | undefined,
  year: number,
  employee: { joinDate: string | null; endDate: string | null },
  used: { adjusted: number; taken: number; booked: number; pending: number }
): Omit<LeaveBalance, "leaveType"> {
  const entitled = policy?.daysPerYear == null ? null : entitlement(policy.daysPerYear, year, employee.joinDate, employee.endDate);
  const remaining = entitled === null ? null : toHalfDays(entitled + used.adjusted - used.taken);
  return {
    entitled,
    adjusted: used.adjusted,
    taken: used.taken,
    booked: used.booked,
    pending: used.pending,
    remaining,
    available: remaining === null ? null : Math.max(0, toHalfDays(remaining - used.booked - used.pending)),
  };
}

/**
 * Whether the days for a leave are there, within one year: null when they are, else how many are
 * left and how many are asked for. Only dates in `working` (the year's working days) use leave,
 * and a date counted once is never counted again.
 */
export function leaveShortfall(input: {
  allowance: number;
  /** Dates already used or held by other requests. */
  booked: Iterable<string>;
  asked: Iterable<string>;
  working: ReadonlySet<string>;
}): { available: number; needed: number } | null {
  const used = new Set([...input.booked].filter((d) => input.working.has(d)));
  const needed = new Set([...input.asked].filter((d) => input.working.has(d) && !used.has(d))).size;
  const available = Math.max(0, toHalfDays(input.allowance - used.size));
  return needed > available ? { available, needed } : null;
}

/** The leave types that have an allowance, in the order given. */
export function trackedTypes(policies: readonly Pick<LeavePolicy, "leaveType" | "daysPerYear">[]): LeaveType[] {
  return policies.filter((p) => p.daysPerYear !== null).map((p) => p.leaveType);
}

/** A leave type the company added itself. Switched off: no new requests, old ones keep the name. */
export interface CustomLeaveType {
  id: string;
  name: string;
  isActive: boolean;
}

export function validateAllowance(days: number | null): string | null {
  if (days === null) return null;
  if (!Number.isFinite(days) || days < 0 || days > MAX_LEAVE_DAYS_PER_YEAR || toHalfDays(days) !== days) {
    return `Days per year must be 0 to ${MAX_LEAVE_DAYS_PER_YEAR}, in half days.`;
  }
  return null;
}

export function validateAdjustment(days: number): string | null {
  if (!Number.isFinite(days) || days === 0 || Math.abs(days) > MAX_LEAVE_DAYS_PER_YEAR || toHalfDays(days) !== days) {
    return "Enter the days to add or take away, in half days (for example 2 or -1.5).";
  }
  return null;
}
