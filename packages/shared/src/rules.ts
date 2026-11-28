/**
 * Rules and holidays (pure functions, no database, no framework).
 *
 * A rule set is one complete rule book: weekends, overtime, late and
 * early rules, missing check-out and alert limits. A company has exactly one
 * GLOBAL rule set, plus optional DEPARTMENT, GROUP and EMPLOYEE (personal) rule sets.
 *
 * Answers the questions the API, the web app and later the attendance
 * calculation (Module 12) and alerts (Module 13) all need:
 *   1. Which rule set applies to an employee?       -> resolveRuleSet
 *   2. Is a date a working day, weekend or holiday? -> dayTypeFor
 *   3. Are these settings allowed?                  -> validateRuleSettings
 */
import { weekdayOf, type EmployeeContext } from "./shifts.ts";
import { validateOtLevels, type OtLevels, type OtRoundMode } from "./overtime.ts";
import type { AlertFrequency, MissingCheckoutResult, OvertimeMode, PunchPairing, RuleScope, WebPunchMode } from "./enums.ts";

// ── Types ───────────────────────────────────────────────────────────

/** Every setting a rule set holds, apart from its name, scope and targets. */
export interface RuleSetSettings {
  /** Weekdays 0 (Sunday) to 6 (Saturday). Empty means no weekend. */
  weekendDays: number[];
  weekendColor: string | null;
  overtimeMode: OvertimeMode;
  compensateEnabled: boolean;
  /** Normal working days: overtime counts only from this many minutes, and never more than the maximum. Empty: no limit. */
  workdayOtEnabled: boolean;
  workdayOtMinMinutes: number | null;
  workdayOtMaxMinutes: number | null;
  weekendOtEnabled: boolean;
  weekendOtMinMinutes: number | null;
  weekendOtMaxMinutes: number | null;
  holidayOtEnabled: boolean;
  holidayOtMinMinutes: number | null;
  holidayOtMaxMinutes: number | null;
  /** Weekly overtime: time worked in a week beyond `weeklyOtMinMinutes`, at most `weeklyOtMaxMinutes`. Shown in reports. */
  weeklyOtEnabled: boolean;
  weeklyOtMinMinutes: number | null;
  weeklyOtMaxMinutes: number | null;
  /** Overtime is rounded to this many minutes (null: not rounded), before the minimum and maximum. */
  otRoundUnit: number | null;
  otRoundMode: OtRoundMode;
  /** Up to three levels per kind of overtime, each with a pay rate. */
  otLevels: OtLevels;
  /** Late by this many minutes or more: half day. Empty: never half day. */
  lateHalfDayFromMin: number | null;
  /** Late by this many minutes or more: full day. Empty: never full day. */
  lateFullDayFromMin: number | null;
  earlyHalfDayFromMin: number | null;
  earlyFullDayFromMin: number | null;
  /** Lateness up to this many minutes is forgiven: it counts as 0 minutes late. */
  lateGraceMinutes: number;
  /** Leaving early by up to this many minutes is forgiven. */
  earlyGraceMinutes: number;
  missingCheckoutResult: MissingCheckoutResult;
  /** FIRST_LAST: time between first and last punch. EVERY_PAIR: only the time between each in and the next out. */
  punchPairing: PunchPairing;
  alertLateLimit: number | null;
  alertEarlyLeaveLimit: number | null;
  alertAbsenceLimit: number | null;
  alertFrequency: AlertFrequency;
  /** WEEKLY alerts: weekday 0 (Sunday) to 6 (Saturday). */
  alertWeekday: number | null;
  /** MONTHLY alerts: day of the month 1 to 31. */
  alertMonthDay: number | null;
  /** Punching from the app: off, only inside the branch area, or anywhere. */
  webPunch: WebPunchMode;
}

export interface HolidayItem {
  id: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD, inclusive
}

/** Who a holiday is for. */
export const HOLIDAY_APPLIES_TO = ["ALL", "DEPARTMENTS", "GROUPS", "EMPLOYEES"] as const;
export type HolidayAppliesTo = (typeof HOLIDAY_APPLIES_TO)[number];

/** A holiday and its list of departments, groups or people (empty for ALL). */
export interface HolidayRule extends Pick<HolidayItem, "name" | "startDate" | "endDate"> {
  appliesTo: HolidayAppliesTo;
  targetIds: readonly string[];
}

/** A holiday as the company-wide list shows it. */
export interface HolidayListItem extends HolidayItem {
  appliesTo: HolidayAppliesTo;
  targets: { id: string; name: string }[];
}

/** The holidays that are this person's: everyone's, plus those naming their department, a group of theirs or them. */
export function holidaysFor<T extends Pick<HolidayRule, "appliesTo" | "targetIds">>(
  holidays: readonly T[],
  person: { employeeId?: string | null; departmentId?: string | null; groupIds?: readonly string[] | null }
): T[] {
  return holidays.filter((h) => {
    if (h.appliesTo === "ALL") return true;
    if (h.appliesTo === "DEPARTMENTS") return Boolean(person.departmentId) && h.targetIds.includes(person.departmentId!);
    if (h.appliesTo === "GROUPS") return (person.groupIds ?? []).some((id) => h.targetIds.includes(id));
    return Boolean(person.employeeId) && h.targetIds.includes(person.employeeId!);
  });
}

export interface RuleSetSummary {
  id: string;
  name: string;
  scope: RuleScope;
  isActive: boolean;
  employeeGroupId: string | null;
  employeeGroupName: string | null;
  departments: { id: string; name: string; branchId: string; branchName: string | null }[];
  /** EMPLOYEE (personal) rule sets: the people it covers. */
  employees: RuleSetPerson[];
  createdAt: string;
}

export interface RuleSetPerson {
  id: string;
  name: string;
  code: string | null;
  branchName: string | null;
}

/** A person offered in the personal rules picker, with the personal rule set already holding them. */
export interface RulePersonOption {
  id: string;
  name: string;
  code: string | null;
  branchName: string | null;
  ruleSetId: string | null;
  ruleSetName: string | null;
}

export interface RuleSetDetail extends RuleSetSettings {
  id: string;
  name: string;
  scope: RuleScope;
  isActive: boolean;
  employeeGroupId: string | null;
  employeeGroupName: string | null;
  departmentIds: string[];
  /** EMPLOYEE (personal) rule sets: the people it covers. */
  employees: RuleSetPerson[];
  createdAt: string;
  updatedAt: string;
}

/** Departments and groups a rule set can target, with the rule set already holding each. */
export interface RuleTargets {
  departments: {
    id: string;
    name: string;
    branchId: string;
    branchName: string | null;
    ruleSetId: string | null;
    ruleSetName: string | null;
  }[];
  groups: { id: string; name: string; ruleSetId: string | null; ruleSetName: string | null }[];
}

export interface GroupOverlap {
  employeeId: string;
  employeeName: string;
  employeeCode: string | null;
  branchId: string | null;
  /** Group rule sets covering this employee, oldest first. The first one applies. */
  ruleSets: { id: string; name: string }[];
}

export interface GroupOverlapsResult {
  /** Employees covered by two or more active group rule sets. */
  total: number;
  /** The first of them (capped), by name. */
  items: GroupOverlap[];
}

// ── Constants ───────────────────────────────────────────────────────

/** Colours an admin can pick for weekends. Stored as the hex value. */
export const WEEKEND_COLORS = [
  { name: "Slate", value: "#cbd5e1" },
  { name: "Sky", value: "#bae6fd" },
  { name: "Emerald", value: "#a7f3d0" },
  { name: "Amber", value: "#fde68a" },
  { name: "Rose", value: "#fecdd3" },
  { name: "Violet", value: "#ddd6fe" },
  { name: "Teal", value: "#99f6e4" },
  { name: "Orange", value: "#fed7aa" },
] as const;

export const DEFAULT_WEEKEND_COLOR = WEEKEND_COLORS[0].value;

/** Longest minutes value accepted anywhere in a rule set (one week). */
export const MAX_RULE_MINUTES = 7 * 24 * 60;

// ── Which rule set applies ──────────────────────────────────────────

export interface ResolvableRuleSet {
  id: string;
  scope: RuleScope;
  isActive: boolean;
  employeeGroupId: string | null;
  departmentIds: string[];
  /** EMPLOYEE (personal) rule sets: the people it covers. Empty for other scopes. */
  employeeIds: string[];
  createdAt: string;
}

function olderThan(a: ResolvableRuleSet, b: ResolvableRuleSet): boolean {
  return a.createdAt < b.createdAt || (a.createdAt === b.createdAt && a.id < b.id);
}

/**
 * The rule set that judges an employee's days. The most specific active one
 * wins: personal, then group, then department, then global. It is used whole,
 * never merged.
 * If two of the employee's groups both have a rule set, the oldest one wins.
 */
export function resolveRuleSet<T extends ResolvableRuleSet>(
  ruleSets: T[],
  employee: Pick<EmployeeContext, "employeeId" | "departmentId" | "groupIds">
): T | null {
  let personal: T | null = null;
  let group: T | null = null;
  let department: T | null = null;
  let global: T | null = null;

  for (const rs of ruleSets) {
    if (rs.scope === "GLOBAL") {
      global = rs;
      continue;
    }
    if (!rs.isActive) continue;
    if (rs.scope === "EMPLOYEE" && rs.employeeIds.includes(employee.employeeId)) {
      if (!personal || olderThan(rs, personal)) personal = rs;
    } else if (rs.scope === "GROUP" && rs.employeeGroupId && employee.groupIds.includes(rs.employeeGroupId)) {
      if (!group || olderThan(rs, group)) group = rs;
    } else if (
      rs.scope === "DEPARTMENT" &&
      employee.departmentId !== null &&
      rs.departmentIds.includes(employee.departmentId)
    ) {
      department = rs;
    }
  }
  return personal ?? group ?? department ?? global;
}

// ── What kind of day ────────────────────────────────────────────────

export type DayType = "WORKING" | "WEEKEND" | "HOLIDAY";

/**
 * Working day, weekend or holiday for one person: the weekend days of their rule set,
 * and the holidays that are theirs (see holidaysFor). A holiday that falls on a
 * weekend is reported as a holiday.
 */
export function dayTypeFor(
  weekendDays: readonly number[],
  holidays: readonly Pick<HolidayItem, "name" | "startDate" | "endDate">[],
  date: string
): { dayType: DayType; holidayName: string | null } {
  const holiday = holidays.find((h) => h.startDate <= date && date <= h.endDate);
  if (holiday) return { dayType: "HOLIDAY", holidayName: holiday.name };
  if (weekendDays.includes(weekdayOf(date))) return { dayType: "WEEKEND", holidayName: null };
  return { dayType: "WORKING", holidayName: null };
}

// ── Safety rules ────────────────────────────────────────────────────

function isWholeMinutes(value: number | null): boolean {
  return value === null || (Number.isInteger(value) && value >= 0 && value <= MAX_RULE_MINUTES);
}

function checkSteps(label: string, half: number | null, full: number | null, out: string[]): void {
  if (!isWholeMinutes(half) || !isWholeMinutes(full)) {
    out.push(`${label} minutes must be whole numbers from 0 to ${MAX_RULE_MINUTES}.`);
  } else if (half !== null && full !== null && half >= full) {
    out.push(`${label}: the half-day minutes must be lower than the full-day minutes.`);
  }
}

function checkRange(label: string, min: number | null, max: number | null, out: string[]): void {
  if (!isWholeMinutes(min) || !isWholeMinutes(max)) {
    out.push(`${label} minutes must be whole numbers from 0 to ${MAX_RULE_MINUTES}.`);
  } else if (min !== null && max !== null && min > max) {
    out.push(`${label}: the minimum cannot be above the maximum.`);
  }
}

/**
 * The spec's safety rules for a rule set, as plain messages. An empty list means
 * the settings can be saved. The database enforces the same rules as a backstop.
 */
export function validateRuleSettings(s: RuleSetSettings): string[] {
  const errors: string[] = [];

  if (s.weekendDays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
    errors.push("Weekend days must be weekdays from Sunday to Saturday.");
  }
  checkSteps("Late arrival", s.lateHalfDayFromMin, s.lateFullDayFromMin, errors);
  checkSteps("Early leaving", s.earlyHalfDayFromMin, s.earlyFullDayFromMin, errors);
  if (!isWholeMinutes(s.lateGraceMinutes) || !isWholeMinutes(s.earlyGraceMinutes)) {
    errors.push(`Grace minutes must be whole numbers from 0 to ${MAX_RULE_MINUTES}.`);
  }
  checkRange("Working-day overtime", s.workdayOtMinMinutes, s.workdayOtMaxMinutes, errors);
  checkRange("Weekend overtime", s.weekendOtMinMinutes, s.weekendOtMaxMinutes, errors);
  checkRange("Holiday overtime", s.holidayOtMinMinutes, s.holidayOtMaxMinutes, errors);
  checkRange("Weekly overtime", s.weeklyOtMinMinutes, s.weeklyOtMaxMinutes, errors);
  errors.push(...validateOtLevels(s.otLevels, s.otRoundUnit));

  const limits = [s.alertLateLimit, s.alertEarlyLeaveLimit, s.alertAbsenceLimit];
  if (limits.some((v) => v !== null && (!Number.isInteger(v) || v < 0))) {
    errors.push("Alert limits must be whole numbers of 0 or more.");
  }
  if (s.alertWeekday !== null && (!Number.isInteger(s.alertWeekday) || s.alertWeekday < 0 || s.alertWeekday > 6)) {
    errors.push("Alert weekday must be from Sunday to Saturday.");
  }
  if (s.alertMonthDay !== null && (!Number.isInteger(s.alertMonthDay) || s.alertMonthDay < 1 || s.alertMonthDay > 31)) {
    errors.push("Alert day of the month must be from 1 to 31.");
  }
  if (s.alertFrequency === "WEEKLY" && s.alertWeekday === null) {
    errors.push("Weekly alerts need a weekday.");
  }
  if (s.alertFrequency === "MONTHLY" && s.alertMonthDay === null) {
    errors.push("Monthly alerts need a day of the month.");
  }
  return errors;
}

/** A holiday's own rule: a name, and an end date that is not before the start. */
export function validateHoliday(h: Pick<HolidayItem, "name" | "startDate" | "endDate">): string[] {
  const errors: string[] = [];
  if (!h.name.trim()) errors.push("Holiday name is required.");
  if (h.endDate < h.startDate) errors.push("Holiday end date cannot be before the start date.");
  return errors;
}

/**
 * Plain sentence describing a late or early rule, for example
 * "30 to 119 minutes: half day. 120 or more: full day."
 */
export function stepRuleSentence(half: number | null, full: number | null): string {
  if (half === null && full === null) return "No rule: this never turns a day into a half or full day.";
  if (half !== null && full !== null && half >= full) {
    return "The half-day number must be lower than the full-day number.";
  }
  if (half !== null && full !== null) {
    return `${half} to ${full - 1} minutes: half day. ${full} or more: full day.`;
  }
  if (half !== null) return `${half} minutes or more: half day. Never a full day.`;
  return `${full} minutes or more: full day. Never a half day.`;
}
