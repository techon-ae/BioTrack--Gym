/**
 * Shift rules engine (pure functions, no database, no framework).
 *
 * Answers three questions the rest of the system depends on:
 *   1. Which week of the month is a date in?                 -> weekOfMonth
 *   2. Which shift applies to an employee on a given date?   -> resolveAssignment
 *   3. Which shift occurrence does a punch belong to?        -> findShiftOccurrence
 *
 * Dates are plain "YYYY-MM-DD" strings (a calendar day with no time zone).
 * Times are "HH:MM" local clock times. Time zones are only used when a real
 * instant (a punch) must be compared with a shift window.
 */

export type ShiftPeriodType = "WEEKLY" | "DAILY" | "CYCLE";
export type CycleUnit = "DAY" | "WEEK" | "MONTH";

/**
 * A repeating round. DAY: slot n is the n-th day of a round of `length` days. WEEK: slots run Monday to
 * Sunday for each of `length` weeks (1 to 7 x length). MONTH: slots are the day of the month, 31 per
 * month, for `length` months. `start` is the day round one begins. `slots` are the slots that work.
 */
export interface ShiftCycle {
  unit: CycleUnit;
  length: number;
  start: string; // YYYY-MM-DD
  slots: number[];
}
export type AssignmentTargetType = "DEPARTMENT" | "GROUP" | "EMPLOYEE";

export interface ShiftRule {
  periodType: ShiftPeriodType;
  /** Weekly shifts: week numbers 1 to 5. */
  weeks: number[];
  /** Daily shifts: weekdays 0 (Sunday) to 6 (Saturday). */
  weekdays: number[];
  /** Cycle shifts: the round. */
  cycle?: ShiftCycle | null;
}

/** One side of unscheduled time: time worked before the shift starts (early in) or after it ends (late out). */
export interface UnscheduledSide {
  /** On: this time can count as overtime. Off: it is ignored. */
  enabled: boolean;
  /** Less than this many minutes counts as nothing. */
  minMinutes: number;
  /** On: once the minimum is reached, all of it counts. Off: only the part beyond the minimum counts. */
  countMinimum: boolean;
}

/** What happens to time worked outside the shift hours. Null or absent = the rules decide (late out only). */
export interface UnscheduledTime {
  earlyIn: UnscheduledSide;
  lateOut: UnscheduledSide;
}

export interface TimeTableRule {
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  crossesMidnight: boolean;
  /**
   * Punch windows, "HH:MM" or empty. Check-in counts from `checkInStart` to `checkInEnd`, check-out from
   * `checkOutStart` to `checkOutEnd`; a punch outside them is ignored. Empty means "no limit": the
   * usual tolerance around the shift applies. Late and early leave are still measured from start and end.
   */
  checkInStart?: string | null;
  checkInEnd?: string | null;
  checkOutStart?: string | null;
  checkOutEnd?: string | null;
  /** Leaving at or after this is not early; before it the full early time counts. Empty = the rule set's early grace. */
  leaveFrom?: string | null;
  /** Minutes worked for a full day / a half day. Empty = the working time, and half of it. */
  fullDayMinutes?: number | null;
  halfDayMinutes?: number | null;
  /** Flexible hours: the day opens at `startTime` and closes at `endTime`; work `fullDayMinutes` any time in between. No late, no early leave. */
  flexible?: boolean;
  /** False: a missing check-in is not judged (never late). Default true. */
  clockInRequired?: boolean;
  /** False: hours worked never make the day a half day or absent. Default true. */
  dayHoursRequired?: boolean;
  /** False: one punch is enough for a present day, and nobody leaves early. Default true. */
  clockOutRequired?: boolean;
  unscheduled?: UnscheduledTime | null;
}

export interface AssignmentRule {
  id: string;
  shiftId: string;
  targetType: AssignmentTargetType;
  targetId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string | null;
  /** Wins over every usual assignment on its dates. */
  temporary?: boolean;
}

export interface EmployeeContext {
  employeeId: string;
  departmentId: string | null;
  groupIds: string[];
}

export interface PunchTolerance {
  /** Minutes before the shift start that a check-in is still accepted. */
  earlyMinutes: number;
  /** Minutes after the shift end that a check-out is still accepted. */
  lateMinutes: number;
}

export const DEFAULT_TOLERANCE: PunchTolerance = { earlyMinutes: 120, lateMinutes: 240 };

/** 0 = Sunday. Matches the weekday numbering used by shifts. */
export const DEFAULT_WEEK_START = 0;

// ── Calendar helpers ────────────────────────────────────────────────

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDate(date: string): { y: number; m: number; d: number } {
  const match = DATE_RE.exec(date);
  if (!match) throw new Error(`Invalid date "${date}", expected YYYY-MM-DD`);
  return { y: +match[1], m: +match[2], d: +match[3] };
}

function formatDate(ms: number): string {
  const dt = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${p(dt.getUTCMonth() + 1)}-${p(dt.getUTCDate())}`;
}

function dateToUtcMs(date: string): number {
  const { y, m, d } = parseDate(date);
  return Date.UTC(y, m - 1, d);
}

/** Weekday of a calendar date: 0 = Sunday ... 6 = Saturday. */
export function weekdayOf(date: string): number {
  return new Date(dateToUtcMs(date)).getUTCDay();
}

export function addDays(date: string, days: number): string {
  return formatDate(dateToUtcMs(date) + days * 86_400_000);
}

/**
 * Week of the month (1 to 5), using calendar weeks.
 * Week 1 is the week that contains the 1st (it may be partial). A 6th calendar
 * row is folded into week 5, because shifts only support weeks 1 to 5.
 */
export function weekOfMonth(date: string, weekStart: number = DEFAULT_WEEK_START): number {
  const { y, m, d } = parseDate(date);
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const offset = (firstWeekday - weekStart + 7) % 7;
  return Math.min(5, Math.floor((d - 1 + offset) / 7) + 1);
}

/** Days from `a` to `b` (negative when b is earlier). */
export function cycleDaysBetween(a: string, b: string): number {
  return Math.round((dateToUtcMs(b) - dateToUtcMs(a)) / 86_400_000);
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** The place in the round a date falls on (1-based), for a cycle that began on `cycle.start`. */
export function cycleSlotOn(cycle: Pick<ShiftCycle, "unit" | "length" | "start">, date: string): number {
  if (cycle.unit === "DAY") return mod(cycleDaysBetween(cycle.start, date), cycle.length) + 1;
  if (cycle.unit === "WEEK") {
    // Rounds line up on Mondays, so slot 1 is always a Monday.
    const monday = addDays(cycle.start, -((weekdayOf(cycle.start) + 6) % 7));
    return mod(cycleDaysBetween(monday, date), 7 * cycle.length) + 1;
  }
  const s = parseDate(cycle.start);
  const d = parseDate(date);
  const months = (d.y - s.y) * 12 + (d.m - s.m);
  return mod(months, cycle.length) * 31 + d.d;
}

/**
 * A cycle counts from the day an assignment starts, so one shift can run from different days for
 * different people. Returns the shift with its cycle `start` set to that day.
 */
export function anchorShift<T extends { periodType: ShiftPeriodType; cycle?: ShiftCycle | null }>(shift: T, start: string): T {
  return shift.periodType === "CYCLE" && shift.cycle ? { ...shift, cycle: { ...shift.cycle, start } } : shift;
}

/** How many slots a cycle has. */
export function cycleSlotCount(unit: CycleUnit, length: number): number {
  return unit === "DAY" ? length : unit === "WEEK" ? 7 * length : 31 * length;
}

// ── Shift applicability ─────────────────────────────────────────────

/**
 * Does the shift apply on this date?
 * Weekly shifts cover EVERY day of their chosen weeks.
 * Daily shifts cover their chosen weekdays in every week.
 */
export function shiftAppliesOn(
  shift: ShiftRule,
  date: string,
  weekStart: number = DEFAULT_WEEK_START
): boolean {
  if (shift.periodType === "CYCLE") return !!shift.cycle && shift.cycle.slots.includes(cycleSlotOn(shift.cycle, date));
  return shift.periodType === "WEEKLY"
    ? shift.weeks.includes(weekOfMonth(date, weekStart))
    : shift.weekdays.includes(weekdayOf(date));
}

/** The hours a timetable gives: what a shift works on a day. */
export interface ShiftHours {
  timeTableId: string;
  timeTableName?: string;
  startTime: string;
  endTime: string;
  crossesMidnight: boolean;
  checkInStart?: string | null;
  checkInEnd?: string | null;
  checkOutStart?: string | null;
  checkOutEnd?: string | null;
  leaveFrom?: string | null;
  /** Minutes worked for a full day / a half day. Empty = the working time, and half of it. */
  fullDayMinutes?: number | null;
  halfDayMinutes?: number | null;
  flexible?: boolean;
  /** False: a missing check-in is not judged (never late). Default true. */
  clockInRequired?: boolean;
  /** False: hours worked never make the day a half day or absent. Default true. */
  dayHoursRequired?: boolean;
  /** False: one punch is enough for a present day, and nobody leaves early. Default true. */
  clockOutRequired?: boolean;
  unscheduled?: UnscheduledTime | null;
}

/** A shift with its own hours and, for daily shifts, other hours on some weekdays (0 = Sunday). */
export interface ShiftWithHours extends ShiftHours {
  periodType: ShiftPeriodType;
  dayHours?: Record<number, ShiftHours>;
  /** Cycle shifts: the round, and the hours of each slot (slot -> hours). */
  cycle?: ShiftCycle | null;
  cycleHours?: Record<number, ShiftHours>;
}

/** The hours a shift works on a date: that weekday's own timetable when it has one, else the shift's. */
export function hoursOn(shift: ShiftWithHours, date: string): ShiftHours {
  const own =
    shift.periodType === "DAILY"
      ? shift.dayHours?.[weekdayOf(date)]
      : shift.periodType === "CYCLE" && shift.cycle
        ? shift.cycleHours?.[cycleSlotOn(shift.cycle, date)]
        : undefined;
  const h: ShiftHours = own ?? shift;
  return {
    timeTableId: h.timeTableId,
    timeTableName: h.timeTableName,
    startTime: h.startTime,
    endTime: h.endTime,
    crossesMidnight: h.crossesMidnight,
    checkInStart: h.checkInStart ?? null,
    checkInEnd: h.checkInEnd ?? null,
    checkOutStart: h.checkOutStart ?? null,
    checkOutEnd: h.checkOutEnd ?? null,
    leaveFrom: h.leaveFrom ?? null,
    fullDayMinutes: h.fullDayMinutes ?? null,
    halfDayMinutes: h.halfDayMinutes ?? null,
    flexible: h.flexible ?? false,
    clockInRequired: h.clockInRequired ?? true,
    dayHoursRequired: h.dayHoursRequired ?? true,
    clockOutRequired: h.clockOutRequired ?? true,
    unscheduled: h.unscheduled ?? null,
  };
}

/**
 * Could two shifts ever apply on the same day? Used to reject conflicting
 * assignments. Two weekly shifts collide when they share a week, two daily
 * shifts when they share a weekday. A weekly and a daily shift always collide
 * (a weekly shift covers every weekday inside its weeks).
 */
export function shiftsCollide(a: ShiftRule, b: ShiftRule): boolean {
  if (a.periodType === "WEEKLY" && b.periodType === "WEEKLY") {
    return a.weeks.some((w) => b.weeks.includes(w));
  }
  if (a.periodType === "DAILY" && b.periodType === "DAILY") {
    return a.weekdays.some((d) => b.weekdays.includes(d));
  }
  return true;
}

// ── Assignment resolution ───────────────────────────────────────────

const TARGET_PRIORITY: Record<AssignmentTargetType, number> = {
  EMPLOYEE: 3,
  GROUP: 2,
  DEPARTMENT: 1,
};

/** Higher wins: any temporary assignment is above every usual one. */
const rankOf = (a: AssignmentRule) => TARGET_PRIORITY[a.targetType] + (a.temporary ? 10 : 0);

export function assignmentActiveOn(a: AssignmentRule, date: string): boolean {
  return a.startDate <= date && (a.endDate === null || date <= a.endDate);
}

/** Do two assignments' date ranges overlap? (null end = open ended) */
export function dateRangesOverlap(
  aStart: string,
  aEnd: string | null,
  bStart: string,
  bEnd: string | null
): boolean {
  return (aEnd === null || bStart <= aEnd) && (bEnd === null || aStart <= bEnd);
}

function targets(a: AssignmentRule, ctx: EmployeeContext): boolean {
  if (a.targetType === "EMPLOYEE") return a.targetId === ctx.employeeId;
  if (a.targetType === "GROUP") return ctx.groupIds.includes(a.targetId);
  return ctx.departmentId !== null && a.targetId === ctx.departmentId;
}

/**
 * Which assignment decides an employee's shift on a date?
 *  - only assignments that target the employee (directly, via a group or department),
 *  - that are active on the date,
 *  - whose shift actually applies on that date (`appliesOn`),
 * then a temporary assignment beats a usual one; between two of the same kind the most
 * specific wins: employee over group over department; ties go to the most recently
 * started assignment. On a day the temporary shift has no hours, the usual one stays.
 */
export function resolveAssignment<T extends AssignmentRule>(
  assignments: T[],
  ctx: EmployeeContext,
  date: string,
  appliesOn: (assignment: T, date: string) => boolean = () => true
): T | null {
  let best: T | null = null;
  for (const a of assignments) {
    if (!targets(a, ctx) || !assignmentActiveOn(a, date) || !appliesOn(a, date)) continue;
    if (!best) {
      best = a;
      continue;
    }
    const pa = rankOf(a);
    const pb = rankOf(best);
    if (pa > pb || (pa === pb && (a.startDate > best.startDate || (a.startDate === best.startDate && a.id > best.id)))) {
      best = a;
    }
  }
  return best;
}

/**
 * Assignments the system skipped when it picked `winner`: same level (for example two groups), a
 * different shift, targeting the employee and applying on that date. More than one of these means
 * the setup is ambiguous (someone in two groups with overlapping shifts), so callers should warn.
 */
export function findCompetingAssignments<T extends AssignmentRule>(
  assignments: T[],
  ctx: EmployeeContext,
  date: string,
  winner: T,
  appliesOn: (assignment: T, date: string) => boolean = () => true
): T[] {
  return assignments.filter(
    (a) =>
      a.id !== winner.id &&
      rankOf(a) === rankOf(winner) &&
      a.shiftId !== winner.shiftId &&
      targets(a, ctx) &&
      assignmentActiveOn(a, date) &&
      appliesOn(a, date)
  );
}

// ── Time zones ──────────────────────────────────────────────────────

/** Local calendar date ("YYYY-MM-DD") of an instant in a time zone. */
export function localDateOf(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Offset (zone local time minus UTC) in ms at a given instant. */
function zoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (t: string) => +parts.find((p) => p.type === t)!.value;
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** Convert a local date + "HH:MM" in a time zone to a real instant. */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const { y, m, d } = parseDate(date);
  const [hh, mm] = time.split(":").map(Number);
  const wallAsUtc = Date.UTC(y, m - 1, d, hh, mm);
  let utc = wallAsUtc - zoneOffsetMs(wallAsUtc, timeZone);
  // Re-check once: near a daylight-saving change the first guess can use the wrong offset.
  const corrected = wallAsUtc - zoneOffsetMs(utc, timeZone);
  if (corrected !== utc) utc = corrected;
  return new Date(utc);
}

// ── Shift windows and punch matching ────────────────────────────────

export interface ShiftWindow {
  /** The date the shift STARTS. A night shift is attributed to this date. */
  shiftDate: string;
  start: Date;
  end: Date;
  /** Earliest accepted check-in. */
  earliest: Date;
  /** Latest accepted check-out. */
  latest: Date;
  /** Latest punch that counts as a check-in; null = no limit. */
  checkInEnd: Date | null;
  /** Earliest punch that counts as a check-out; null = no limit. */
  checkOutStart: Date | null;
  /** Leaving at or after this is not early; null = use the rule set's grace. */
  leaveFrom: Date | null;
}

/** The instant of a clock time that falls closest to `anchor`, looking a day back to two days ahead of the shift date. */
function nearestInstant(shiftDate: string, time: string, anchor: Date, timeZone: string): Date {
  let best = zonedTimeToUtc(shiftDate, time, timeZone);
  let distance = Math.abs(best.getTime() - anchor.getTime());
  for (let d = -1; d <= 2; d++) {
    const candidate = zonedTimeToUtc(addDays(shiftDate, d), time, timeZone);
    const gap = Math.abs(candidate.getTime() - anchor.getTime());
    if (gap < distance) {
      best = candidate;
      distance = gap;
    }
  }
  return best;
}

/** Real start/end instants of a shift that starts on `shiftDate`. */
export function shiftWindow(
  shiftDate: string,
  timeTable: TimeTableRule,
  timeZone: string,
  tolerance: PunchTolerance = DEFAULT_TOLERANCE
): ShiftWindow {
  const start = zonedTimeToUtc(shiftDate, timeTable.startTime, timeZone);
  const endDate = timeTable.crossesMidnight ? addDays(shiftDate, 1) : shiftDate;
  const end = zonedTimeToUtc(endDate, timeTable.endTime, timeZone);
  return {
    shiftDate,
    start,
    end,
    // A set check-in start / check-out end replaces the usual tolerance around the shift.
    earliest: timeTable.checkInStart
      ? nearestInstant(shiftDate, timeTable.checkInStart, start, timeZone)
      : new Date(start.getTime() - tolerance.earlyMinutes * 60_000),
    latest: timeTable.checkOutEnd
      ? nearestInstant(shiftDate, timeTable.checkOutEnd, end, timeZone)
      : new Date(end.getTime() + tolerance.lateMinutes * 60_000),
    checkInEnd: timeTable.checkInEnd ? nearestInstant(shiftDate, timeTable.checkInEnd, start, timeZone) : null,
    checkOutStart: timeTable.checkOutStart ? nearestInstant(shiftDate, timeTable.checkOutStart, end, timeZone) : null,
    leaveFrom: timeTable.leaveFrom ? nearestInstant(shiftDate, timeTable.leaveFrom, end, timeZone) : null,
  };
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Why the punch windows of a timetable cannot be used, or null when they are fine (or not set).
 * The windows must make sense around the shift: check-in opens before the start and closes before
 * the end, check-out opens after the start and closes after the end.
 */
export function timeTableWindowProblem(tt: TimeTableRule): string | null {
  const entries: [string, string | null | undefined][] = [
    ["Earliest check-in", tt.checkInStart],
    ["On time until", tt.checkInEnd],
    ["Latest check-out", tt.checkOutEnd],
    ["Earliest check-out", tt.checkOutStart],
    ["Can leave from", tt.leaveFrom],
  ];
  for (const [label, value] of entries) {
    if (value && !HHMM.test(value)) return `${label} must be a time like 08:30.`;
  }
  if (!entries.some(([, v]) => v)) return null;

  const w = shiftWindow("2026-01-05", tt, "UTC");
  const at = (v: Date) => v.getTime();
  if (tt.checkInStart && at(w.earliest) > at(w.start)) return "Earliest check-in must be at or before the start time.";
  if (tt.checkInEnd && at(w.checkInEnd!) < at(w.start)) return "On time until must be at or after the start time.";
  if (tt.checkInEnd && at(w.checkInEnd!) >= at(w.end)) return "On time until must be before the end time.";
  if (tt.checkOutEnd && at(w.latest) < at(w.end)) return "Latest check-out must be at or after the end time.";
  if (tt.leaveFrom && w.leaveFrom) {
    if (at(w.leaveFrom) <= at(w.start)) return "Can leave from must be after the start time.";
    if (at(w.leaveFrom) > at(w.end)) return "Can leave from must be at or before the end time.";
  }
  if (tt.checkOutStart && w.checkOutStart) {
    if (at(w.checkOutStart) <= at(w.start)) return "Earliest check-out must be after the start time.";
    if (at(w.checkOutStart) > at(w.end)) return "Earliest check-out must be at or before the end time.";
    if (tt.checkOutEnd && at(w.checkOutStart) > at(w.latest)) return "Earliest check-out must be before the latest check-out.";
  }
  return null;
}

/**
 * Which shift occurrence does a punch belong to?
 * A night shift is attributed to the day it starts, so a punch at 06:05 may belong
 * to yesterday's shift. We therefore test two candidate shift dates: the punch's
 * local date and the day before. If both windows contain the punch, the one whose
 * start is closest to the punch wins.
 *
 * `lookup` returns what applies on a shift date (the time table and any extra data),
 * or null when the employee has no shift that day.
 */
export function findShiftOccurrence<T extends { timeTable: TimeTableRule }>(
  punchedAt: Date,
  timeZone: string,
  lookup: (shiftDate: string) => T | null,
  tolerance: PunchTolerance = DEFAULT_TOLERANCE
): (T & { window: ShiftWindow }) | null {
  const today = localDateOf(punchedAt, timeZone);
  const t = punchedAt.getTime();
  let best: (T & { window: ShiftWindow }) | null = null;
  let bestDistance = Infinity;

  for (const date of [today, addDays(today, -1)]) {
    const found = lookup(date);
    if (!found) continue;
    const window = shiftWindow(date, found.timeTable, timeZone, tolerance);
    if (t < window.earliest.getTime() || t > window.latest.getTime()) continue;
    const distance = Math.abs(t - window.start.getTime());
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { ...found, window };
    }
  }
  return best;
}
