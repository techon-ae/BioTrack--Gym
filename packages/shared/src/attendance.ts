/**
 * Attendance engine (pure functions, no database, no framework).
 *
 * Turns one employee's punches for one day into one result: first in, last out,
 * worked, break, late, early, overtime and a status. Everything it needs is passed
 * in (`AttendanceInput`), so the same code runs in the API, in tests and in the
 * "how was this worked out" view, and always gives the same answer.
 *
 * It also returns a plain-English trace of each decision and a verdict for every
 * punch (used, or ignored and why), so an admin can see exactly how a result was reached.
 *
 * Rules (from the spec):
 *   - Raw punches are never changed; only APPROVED requests count.
 *   - A manual punch counts only while its request is APPROVED.
 *   - A night shift belongs to the day it started.
 *   - No result before the join date or after the end date.
 *   - Minutes are never negative and last out is never before first in.
 */
import {
  DEFAULT_TOLERANCE,
  addDays,
  localDateOf,
  shiftWindow,
  zonedTimeToUtc,
  type PunchTolerance,
  type ShiftWindow,
  type TimeTableRule,
  type UnscheduledSide,
} from "./shifts.ts";
import type { DayType, RuleSetSettings } from "./rules.ts";
import type { DayStatus, PunchSource, PunchState, RequestStatus } from "./enums.ts";
import { gapMs, mergeSpans, pairInstants, totalMs, type Span } from "./punch-pairing.ts";
import { otKindOf, roundMinutes, splitLevels, type OtSplit } from "./overtime.ts";

// ── Types ───────────────────────────────────────────────────────────

/** The shift an employee works on one date. */
export interface ShiftDay {
  shiftId: string | null;
  shiftName: string;
  timeTable: TimeTableRule;
  /** Scheduled breaks, "HH:MM" local times. A break never crosses midnight. */
  breaks: { startTime: string; endTime: string }[];
}

export interface AttendancePunch {
  id: number;
  at: Date;
  state: PunchState;
  source: PunchSource;
  /** Status of the request behind a MANUAL punch; null for device punches. */
  requestStatus: RequestStatus | null;
}

/** An APPROVED request (the caller passes approved ones only). */
export interface AttendanceRequest {
  id: string;
  type: "LEAVE" | "OVERTIME" | "TRAINING";
  startAt: Date;
  endAt: Date; // exclusive
}

export interface AttendanceInput {
  /** The day being worked out ("YYYY-MM-DD"), in the employee's branch time zone. */
  workDate: string;
  timeZone: string;
  now: Date;
  employee: { joinDate: string | null; endDate: string | null };
  /** Shifts on the day before, the day itself and the day after (needed for night shifts). */
  shifts: { prev: ShiftDay | null; day: ShiftDay | null; next: ShiftDay | null };
  dayType: DayType;
  holidayName: string | null;
  ruleSetId: string | null;
  ruleSetName: string | null;
  /** Null when the company has no rule set: nothing is judged late and overtime is off. */
  rules: RuleSetSettings | null;
  requests: AttendanceRequest[];
  /** Punches from local 00:00 the day before to local 00:00 two days after. */
  punches: AttendancePunch[];
  tolerance?: PunchTolerance;
  /** Punches closer together than this are one punch (double taps, two devices). */
  duplicateSeconds?: number;
}

export type TraceStepKind =
  | "EMPLOYMENT"
  | "SHIFT"
  | "DAY_TYPE"
  | "REQUESTS"
  | "PUNCHES"
  | "TIMES"
  | "STATUS"
  | "OVERTIME";

export interface TraceStep {
  step: TraceStepKind;
  text: string;
  /** Adds nothing beside the day's numbers and punch list (nothing applied, or it repeats them): screens may leave it out. */
  quiet?: boolean;
}

export type PunchIgnoredReason = "DUPLICATE" | "NOT_APPROVED" | "OTHER_DAY" | "OUTSIDE_WINDOW";

export interface PunchVerdict {
  id: number;
  at: string; // ISO instant
  state: PunchState;
  source: PunchSource;
  used: boolean;
  reason: PunchIgnoredReason | null;
  /** For OTHER_DAY: the day the punch belongs to. */
  belongsTo: string | null;
}

export interface DayResult {
  status: DayStatus;
  dayType: DayType;
  /** True while the day is still running: the result can still change. */
  provisional: boolean;
  /** True when the shift's end has passed but the day is still open for late punches. */
  shiftOver: boolean;
  firstInAt: Date | null;
  lastOutAt: Date | null;
  /** Working time the shift asks for: 0 on a weekend, a holiday or a day with no shift. Leave does not lower it. */
  scheduledMinutes: number;
  workedMinutes: number;
  breakMinutes: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  /** The overtime split into the rule set's levels for this kind of day (all level 1 without levels). */
  overtimeLevels: OtSplit;
  leaveRequestId: string | null;
  shiftId: string | null;
  ruleSetId: string | null;
}

/** Why a day gets no row. */
export type SkipReason = "BEFORE_JOIN" | "AFTER_END" | "FUTURE" | "NOT_STARTED" | "NO_SHIFT";

export type AttendanceOutcome =
  | { kind: "ROW"; result: DayResult; trace: TraceStep[]; punches: PunchVerdict[] }
  | { kind: "SKIP"; reason: SkipReason; trace: TraceStep[]; punches: PunchVerdict[] };

export const DUPLICATE_PUNCH_SECONDS = 60;

export const DAY_STATUS_LABEL: Record<DayStatus, string> = {
  PRESENT: "Present",
  ABSENT: "Absent",
  HALF_DAY: "Half day",
  LEAVE: "Leave",
  HOLIDAY: "Holiday",
  WEEKEND: "Weekend",
  INCOMPLETE: "Incomplete",
  NOT_IN: "Not in yet",
};

/** The label of one day: "Not in yet" becomes "No punch" once the shift has ended. */
export function dayStatusLabel(status: DayStatus, shiftOver = false): string {
  return status === "NOT_IN" && shiftOver ? "No punch" : DAY_STATUS_LABEL[status];
}

export const SKIP_REASON_LABEL: Record<SkipReason, string> = {
  BEFORE_JOIN: "Before the employee joined",
  AFTER_END: "After the employee's last day",
  FUTURE: "This day has not happened yet",
  NOT_STARTED: "The shift has not finished yet and there are no punches",
  NO_SHIFT: "No shift assigned and no punches",
};

// ── Small helpers ───────────────────────────────────────────────────

const MINUTE = 60_000;

/**
 * A later punch counts as a check-out only when it comes at least this long after the check-in.
 * A second scan a minute or two after checking in (a re-scan, a test) is not someone leaving.
 */
const MIN_STAY_MINUTES = 5;

/** Whole minutes in a span of milliseconds, never negative. */
const minutesOf = (ms: number): number => Math.max(0, Math.floor(ms / MINUTE));

/** Overlap of two time ranges in milliseconds. */
function overlapMs(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

/** "7h 45m", "45m", "0m". */
export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** Local "HH:MM" of an instant. */
export function localTimeOf(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
}

// ── Which day does a punch belong to ────────────────────────────────

/** A shift window together with the date the shift starts. */
export interface KnownWindow {
  date: string;
  window: ShiftWindow;
}

function knownWindows(i: AttendanceInput, tolerance: PunchTolerance): KnownWindow[] {
  const list: KnownWindow[] = [];
  const add = (date: string, s: ShiftDay | null) => {
    if (s) list.push({ date, window: shiftWindow(date, s.timeTable, i.timeZone, tolerance) });
  };
  add(addDays(i.workDate, -1), i.shifts.prev);
  add(i.workDate, i.shifts.day);
  add(addDays(i.workDate, 1), i.shifts.next);
  return list;
}

/**
 * The day a punch belongs to. If it falls inside a shift window (start minus the early
 * tolerance to end plus the late tolerance), it belongs to that shift's start date; when
 * two windows contain it, the shift whose start is closest wins. Otherwise it belongs to
 * its own local calendar date. So 06:00 after a 22:00 shift belongs to the evening before,
 * and 23:30 before a 00:30 shift belongs to the next day.
 */
export function ownerDate(at: Date, windows: KnownWindow[], timeZone: string): string {
  const t = at.getTime();
  let best: KnownWindow | null = null;
  let bestDistance = Infinity;
  for (const w of windows) {
    if (t < w.window.earliest.getTime() || t > w.window.latest.getTime()) continue;
    const distance = Math.abs(t - w.window.start.getTime());
    if (distance < bestDistance) {
      bestDistance = distance;
      best = w;
    }
  }
  return best ? best.date : localDateOf(at, timeZone);
}

/** Days whose result can change when a punch at this local date arrives (night shifts reach back and forward). */
export function affectedDates(localDate: string): string[] {
  return [addDays(localDate, -1), localDate, addDays(localDate, 1)];
}

/** Drops unapproved manual punches and duplicates, and keeps only this day's punches. */
function sortPunches(i: AttendanceInput, windows: KnownWindow[]): { used: AttendancePunch[]; verdicts: PunchVerdict[] } {
  const duplicateMs = (i.duplicateSeconds ?? DUPLICATE_PUNCH_SECONDS) * 1000;
  const sorted = [...i.punches].sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id);
  const used: AttendancePunch[] = [];
  const verdicts: PunchVerdict[] = [];
  let lastKept: number | null = null;

  for (const p of sorted) {
    const verdict: PunchVerdict = {
      id: p.id,
      at: p.at.toISOString(),
      state: p.state,
      source: p.source,
      used: false,
      reason: null,
      belongsTo: null,
    };
    if (p.source === "MANUAL" && p.requestStatus !== "APPROVED") {
      verdict.reason = "NOT_APPROVED";
    } else if (lastKept !== null && p.at.getTime() - lastKept < duplicateMs) {
      verdict.reason = "DUPLICATE";
    } else {
      lastKept = p.at.getTime();
      const owner = ownerDate(p.at, windows, i.timeZone);
      if (owner === i.workDate) {
        verdict.used = true;
        used.push(p);
      } else {
        verdict.reason = "OTHER_DAY";
        verdict.belongsTo = owner;
      }
    }
    verdicts.push(verdict);
  }
  return { used, verdicts };
}

// ── Breaks ──────────────────────────────────────────────────────────

/** Break minutes inside the worked span: break punches when there are any, else the scheduled breaks. */
function breakMinutes(i: AttendanceInput, used: AttendancePunch[], span: [number, number]): { minutes: number; from: string } {
  let total = 0;
  let paired = false;
  let outAt: number | null = null;
  for (const p of used) {
    if (p.state === "BREAK_OUT") outAt = p.at.getTime();
    else if (p.state === "BREAK_IN" && outAt !== null) {
      total += overlapMs(outAt, p.at.getTime(), span[0], span[1]);
      outAt = null;
      paired = true;
    }
  }
  if (paired) return { minutes: minutesOf(total), from: "break punches" };

  const shift = i.shifts.day;
  if (!shift || shift.breaks.length === 0) return { minutes: 0, from: "none" };
  const start = shift.timeTable.startTime;
  for (const b of shift.breaks) {
    // On a night shift, a break before the start time (e.g. 02:00 on a 22:00 shift) is after midnight.
    const date = shift.timeTable.crossesMidnight && b.startTime < start ? addDays(i.workDate, 1) : i.workDate;
    const bs = zonedTimeToUtc(date, b.startTime, i.timeZone).getTime();
    const be = zonedTimeToUtc(date, b.endTime, i.timeZone).getTime();
    total += overlapMs(bs, be, span[0], span[1]);
  }
  return { minutes: minutesOf(total), from: "the shift's scheduled breaks" };
}

/** "Count every in and out": drops a punch that follows the counted one too closely to be a real exit or return. */
function dropRepeats(used: AttendancePunch[], verdicts: PunchVerdict[]): AttendancePunch[] {
  const kept: AttendancePunch[] = [];
  for (const p of used) {
    const previous = kept[kept.length - 1];
    if (!previous || p.at.getTime() - previous.at.getTime() >= MIN_STAY_MINUTES * MINUTE) {
      kept.push(p);
      continue;
    }
    const v = verdicts.find((x) => x.id === p.id);
    if (v) {
      v.used = false;
      v.reason = "DUPLICATE";
    }
  }
  return kept;
}

/**
 * Worked and break minutes when every pair counts. Time between pairs is not work. A scheduled break
 * is taken off only where the person stayed in through it, and not at all when they punched breaks.
 */
function pairedMinutes(i: AttendanceInput, used: AttendancePunch[], stays: Span[]): { worked: number; brk: { minutes: number; from: string } } {
  if (stays.length === 0) return { worked: 0, brk: { minutes: 0, from: "none" } };
  const punchedBreaks = used.some((p) => p.state === "BREAK_OUT") && used.some((p) => p.state === "BREAK_IN");
  const scheduled = punchedBreaks ? 0 : stays.reduce((sum, stay) => sum + breakMinutes(i, [], stay).minutes, 0);
  const worked = Math.max(0, minutesOf(totalMs(stays)) - scheduled);
  const span = minutesOf(stays[stays.length - 1][1] - stays[0][0]);
  return { worked, brk: { minutes: Math.max(0, span - worked), from: "time out between punches and breaks stayed in for" } };
}

// ── Overtime ────────────────────────────────────────────────────────

/** Rounds overtime to the rule set's unit, then applies the minimum and maximum. */
function clampOvertime(i: AttendanceInput, raw: number, min: number | null, max: number | null): number {
  const minutes = i.rules ? roundMinutes(raw, i.rules.otRoundUnit, i.rules.otRoundMode) : raw;
  if (min !== null && minutes < min) return 0;
  if (max !== null && minutes > max) return max;
  return minutes;
}

/** Approved overtime time inside the time at work. `regular` (the shift itself) is left out: it is normal work, not overtime. */
function approvedOvertime(i: AttendanceInput, spans: Span[], regular?: Span): number {
  let total = 0;
  for (const r of i.requests) {
    if (r.type !== "OVERTIME") continue;
    for (const span of spans) {
      const from = Math.max(r.startAt.getTime(), span[0]);
      const to = Math.min(r.endAt.getTime(), span[1]);
      if (to <= from) continue;
      total += to - from - (regular ? overlapMs(from, to, regular[0], regular[1]) : 0);
    }
  }
  return minutesOf(total);
}

/** Time worked outside the shift on one side, after the timetable's settings: off = 0, below the minimum = 0, else all of it or only the part beyond the minimum. */
function unscheduledMinutes(minutes: number, side: UnscheduledSide): number {
  if (!side.enabled || minutes <= 0 || minutes < side.minMinutes) return 0;
  return side.countMinimum ? minutes : minutes - side.minMinutes;
}

function overtimeFor(
  i: AttendanceInput,
  spans: Span[],
  workedMinutes: number,
  window: ShiftWindow | null,
  trace: TraceStep[]
): number {
  const r = i.rules;
  if (!r || r.overtimeMode === "DISABLED") {
    trace.push({ step: "OVERTIME", text: "Overtime is off in the rules, so none is counted.", quiet: true });
    return 0;
  }

  if (i.dayType !== "WORKING") {
    const isHoliday = i.dayType === "HOLIDAY";
    const enabled = isHoliday ? r.holidayOtEnabled : r.weekendOtEnabled;
    const label = isHoliday ? "Holiday" : "Weekend";
    if (!enabled) {
      trace.push({ step: "OVERTIME", text: `${label} overtime is off, so time worked today is not overtime.`, quiet: workedMinutes === 0 });
      return 0;
    }
    const raw = r.overtimeMode === "AUTO" ? workedMinutes : approvedOvertime(i, spans);
    const min = isHoliday ? r.holidayOtMinMinutes : r.weekendOtMinMinutes;
    const max = isHoliday ? r.holidayOtMaxMinutes : r.weekendOtMaxMinutes;
    const ot = clampOvertime(i, raw, min, max);
    trace.push({
      step: "OVERTIME",
      text:
        r.overtimeMode === "AUTO"
          ? `${label} work counts as overtime: ${formatMinutes(raw)} worked, ${formatMinutes(ot)} counted after the limits.`
          : `${label} overtime needs approval: ${formatMinutes(raw)} approved and worked, ${formatMinutes(ot)} counted after the limits.`,
      quiet: raw === 0 && ot === 0,
    });
    return ot;
  }

  // Working day: work out the extra time first, then apply the rule set's working-day limits.
  if (!r.workdayOtEnabled) {
    trace.push({ step: "OVERTIME", text: "Normal-day overtime is off, so time worked beyond the shift is not overtime.", quiet: true });
    return 0;
  }
  const flexTable = i.shifts.day?.timeTable;
  const flexible = Boolean(flexTable?.flexible && flexTable.fullDayMinutes);
  let raw: number;
  let what: string;
  if (flexible) {
    // Flexible hours: overtime is whatever is worked beyond the hours required, not time after a fixed end.
    const required = flexTable!.fullDayMinutes as number;
    const over = Math.max(0, workedMinutes - required);
    if (r.overtimeMode === "APPROVAL") {
      raw = Math.min(over, approvedOvertime(i, spans));
      what = `${formatMinutes(raw)} of approved overtime, within the ${formatMinutes(over)} worked beyond the ${formatMinutes(required)} required`;
    } else {
      raw = over;
      what = over > 0 ? `Worked ${formatMinutes(over)} more than the ${formatMinutes(required)} required` : "Did not work more than the hours required";
    }
  } else if (r.overtimeMode === "APPROVAL") {
    // Only approved time outside the shift itself counts: approved hours inside the shift are normal work.
    raw = approvedOvertime(i, spans, window ? [window.start.getTime(), window.end.getTime()] : undefined);
    what = raw > 0 ? `${formatMinutes(raw)} of approved overtime was worked outside the shift` : "No approved overtime was worked outside the shift";
  } else {
    // AUTO: time after the shift end, and before the start when the timetable counts early in.
    if (!window || spans.length === 0) {
      trace.push({ step: "OVERTIME", text: "No shift end to measure overtime from.", quiet: true });
      return 0;
    }
    const unscheduled = i.shifts.day?.timeTable.unscheduled;
    // Time before the start and after the end, without the time spent out in between.
    const [first, last] = [spans[0][0], spans[spans.length - 1][1]];
    const start = window.start.getTime();
    const end = window.end.getTime();
    const before = minutesOf(start - first - gapMs(spans, first, start));
    const after = minutesOf(last - end - gapMs(spans, end, last));
    if (unscheduled) {
      const early = unscheduledMinutes(before, unscheduled.earlyIn);
      const late = unscheduledMinutes(after, unscheduled.lateOut);
      raw = early + late;
      const parts: string[] = [];
      if (early > 0) parts.push(`${formatMinutes(early)} before the shift started`);
      if (late > 0) parts.push(`${formatMinutes(late)} after the shift ended`);
      what = parts.length > 0 ? `Counted ${parts.join(" and ")} (this timetable's unscheduled time settings)` : "No unscheduled time counted";
    } else {
      raw = after;
      what = raw > 0 ? `Stayed ${formatMinutes(raw)} after the shift ended` : "Did not stay after the shift ended";
    }
  }

  const ot = clampOvertime(i, raw, r.workdayOtMinMinutes, r.workdayOtMaxMinutes);
  const none = raw === 0 && ot === 0;
  trace.push({
    step: "OVERTIME",
    text: none
      ? `${what}.`
      : ot === raw
        ? `${what}: counted as overtime.`
        : `${what}; ${formatMinutes(ot)} counted after the working-day limits.`,
    quiet: none,
  });
  return ot;
}

// ── The day ─────────────────────────────────────────────────────────

/** Works out one employee's day. See the file header for the rules. */
export function computeDay(i: AttendanceInput): AttendanceOutcome {
  const trace: TraceStep[] = [];
  const tolerance = i.tolerance ?? DEFAULT_TOLERANCE;
  const windows = knownWindows(i, tolerance);
  const sorted = sortPunches(i, windows);
  let used = sorted.used;
  const verdicts = sorted.verdicts;
  const tz = i.timeZone;
  const skip = (reason: SkipReason): AttendanceOutcome => {
    trace.push({ step: "STATUS", text: `No result is saved: ${SKIP_REASON_LABEL[reason].toLowerCase()}.` });
    return { kind: "SKIP", reason, trace, punches: verdicts };
  };

  // 1. Employment dates.
  const { joinDate, endDate } = i.employee;
  if (joinDate && i.workDate < joinDate) {
    trace.push({ step: "EMPLOYMENT", text: `Joined on ${joinDate}.` });
    return skip("BEFORE_JOIN");
  }
  if (endDate && i.workDate > endDate) {
    trace.push({ step: "EMPLOYMENT", text: `Last day was ${endDate}.` });
    return skip("AFTER_END");
  }
  const today = localDateOf(i.now, tz);
  if (i.workDate > today) return skip("FUTURE");

  // 2. Shift and rule set.
  const shift = i.shifts.day;
  const flexible = shift?.timeTable.flexible === true;
  const window = shift ? shiftWindow(i.workDate, shift.timeTable, tz, tolerance) : null;
  trace.push({
    step: "SHIFT",
    text: shift
      ? flexible
        ? `Shift ${shift.shiftName}: flexible hours. Work ${formatMinutes(shift.timeTable.fullDayMinutes ?? 0)} any time between ${shift.timeTable.startTime} and ${shift.timeTable.endTime}${
            shift.timeTable.crossesMidnight ? " (ends the next day)" : ""
          }.`
        : `Shift ${shift.shiftName}: ${shift.timeTable.startTime} to ${shift.timeTable.endTime}${
            shift.timeTable.crossesMidnight ? " (ends the next day)" : ""
          }.`
      : "No shift is assigned on this day.",
  });
  trace.push({
    step: "DAY_TYPE",
    text:
      (i.dayType === "HOLIDAY"
        ? `Holiday: ${i.holidayName ?? "holiday"}.`
        : i.dayType === "WEEKEND"
          ? "Weekend."
          : "Working day.") + (i.ruleSetName ? ` Rules from "${i.ruleSetName}".` : " No rule set applies."),
  });

  // 3. Approved requests.
  const dayStart = zonedTimeToUtc(i.workDate, "00:00", tz).getTime();
  const dayEnd = zonedTimeToUtc(addDays(i.workDate, 1), "00:00", tz).getTime();
  const leave = i.requests.find(
    (r) => r.type === "LEAVE" && overlapMs(r.startAt.getTime(), r.endAt.getTime(), dayStart, dayEnd) > 0
  );
  const training = window
    ? i.requests
        .filter((r) => r.type === "TRAINING")
        .map((r) => [Math.max(r.startAt.getTime(), window.start.getTime()), Math.min(r.endAt.getTime(), window.end.getTime())] as [number, number])
        .filter(([s, e]) => e > s)
    : [];
  const requestNotes: string[] = [];
  if (leave) requestNotes.push("approved leave");
  if (training.length) requestNotes.push("approved training");
  const reachStart = window ? window.earliest.getTime() : dayStart;
  const reachEnd = window ? window.latest.getTime() : dayEnd;
  if (i.requests.some((r) => r.type === "OVERTIME" && overlapMs(r.startAt.getTime(), r.endAt.getTime(), reachStart, reachEnd) > 0)) {
    requestNotes.push("approved overtime");
  }
  trace.push({
    step: "REQUESTS",
    text: requestNotes.length ? `Approved requests: ${requestNotes.join(", ")}.` : "No approved requests for this day.",
    // Leave decides the day, so the result already says it.
    quiet: requestNotes.every((note) => note === "approved leave"),
  });

  // 3b. Punch limits of the timetable. A punch before "earliest check-in" or after "latest check-out"
  // is ignored (when those are set). "On time until" does not drop punches: it only decides who is late.
  const tt = shift?.timeTable;
  if (window && (tt?.checkInStart || tt?.checkOutEnd) && used.length > 0) {
    const inside = (p: AttendancePunch) =>
      (!tt?.checkInStart || p.at.getTime() >= window.earliest.getTime()) && (!tt?.checkOutEnd || p.at.getTime() <= window.latest.getTime());
    const kept = used.filter(inside);
    for (const p of used) {
      if (kept.includes(p)) continue;
      const v = verdicts.find((x) => x.id === p.id);
      if (v) {
        v.used = false;
        v.reason = "OUTSIDE_WINDOW";
      }
    }
    used = kept;
  }
  const paired = i.rules?.punchPairing === "EVERY_PAIR";
  if (paired) used = dropRepeats(used, verdicts);

  // 4. Punches.
  const ignored = verdicts.filter((v) => !v.used && v.reason !== "OTHER_DAY").length;
  trace.push({
    step: "PUNCHES",
    text:
      (used.length === 0
        ? ignored
          ? "No punch counted."
          : "No punches for this day."
        : `${used.length} punch${used.length === 1 ? "" : "es"} used: ${used.map((p) => localTimeOf(p.at, tz)).join(", ")}.`) +
      (ignored ? ` ${ignored} ignored.` : ""),
    quiet: true,
  });

  // 5. Times. Presence = punches, plus approved training inside the shift.
  const checkInPunch = used[0] ?? null;
  const firstIn = checkInPunch?.at ?? null;
  // With an "earliest check-out", a last punch before it is a punch during the day, not the check-out.
  const earliestOut = window?.checkOutStart ?? null;
  // When every pair counts, an odd number of punches means the last stay was never closed.
  const unclosed = paired && used.length % 2 === 1;
  const lastUsed = used.length >= 2 && !unclosed ? used[used.length - 1] : null;
  const checkOutPunch = lastUsed && (!earliestOut || lastUsed.at.getTime() >= earliestOut.getTime()) ? lastUsed : null;
  if (lastUsed && !checkOutPunch && earliestOut) {
    trace.push({
      step: "PUNCHES",
      text: `The last punch (${localTimeOf(lastUsed.at, tz)}) is before the earliest check-out (${localTimeOf(earliestOut, tz)}), so it is not counted as a check-out.`,
    });
  }
  const lastPunch = checkOutPunch && firstIn && checkOutPunch.at.getTime() > firstIn.getTime() ? checkOutPunch.at : null;
  const lastOut = lastPunch && firstIn && lastPunch.getTime() - firstIn.getTime() >= MIN_STAY_MINUTES * MINUTE ? lastPunch : null;
  if (lastPunch && !lastOut && firstIn) {
    trace.push({
      step: "PUNCHES",
      text: `The last punch (${localTimeOf(lastPunch, tz)}) is under ${MIN_STAY_MINUTES} min after the check-in, so it is not counted as a check-out.`,
    });
  }
  if (unclosed && used.length > 1) {
    trace.push({
      step: "PUNCHES",
      text: `The last punch (${localTimeOf(used[used.length - 1].at, tz)}) is a check-in with no check-out after it.`,
    });
  }
  const punchSpan: Span | null = firstIn && lastOut ? [firstIn.getTime(), lastOut.getTime()] : null;
  // The time at work from punches: every in and out pair, or first in to last out.
  const stays: Span[] = paired ? pairInstants(used.map((p) => p.at.getTime())) : punchSpan ? [punchSpan] : [];
  let worked: number;
  let brk: { minutes: number; from: string };
  if (paired) {
    ({ worked, brk } = pairedMinutes(i, used, stays));
    if (stays.length > 0) {
      const list = stays.map(([s, e]) => `${localTimeOf(new Date(s), tz)} to ${localTimeOf(new Date(e), tz)}`);
      trace.push({ step: "PUNCHES", text: `Every in and out counts. At work ${list.join(", ")}.` });
    }
  } else {
    brk = punchSpan ? breakMinutes(i, used, punchSpan) : { minutes: 0, from: "none" };
    worked = punchSpan ? Math.max(0, minutesOf(punchSpan[1] - punchSpan[0]) - brk.minutes) : 0;
  }
  for (const [s, e] of training) {
    worked += minutesOf(e - s - stays.reduce((sum, stay) => sum + overlapMs(s, e, stay[0], stay[1]), 0));
  }
  const starts = [firstIn?.getTime(), ...training.map((t) => t[0])].filter((v): v is number => v !== undefined);
  const ends = [lastOut?.getTime(), ...training.map((t) => t[1])].filter((v): v is number => v !== undefined);
  const presenceStart = starts.length ? Math.min(...starts) : null;
  const presenceEnd = ends.length ? Math.max(...ends) : null;
  const presenceSpan: [number, number] | null =
    presenceStart !== null && presenceEnd !== null && presenceEnd > presenceStart ? [presenceStart, presenceEnd] : null;

  // Overtime looks at the time actually at work. A day with no check-out and no training earns none.
  const workSpans: Span[] = !presenceSpan ? [] : paired ? mergeSpans([...stays, ...training]) : [presenceSpan];

  // Late and early only on a working day with a shift. Inside the grace they count as 0.
  // Flexible hours are never late and never leave early: only the hours worked count.
  const judged = window !== null && i.dayType === "WORKING" && !flexible;
  // A timetable can say a check-in or check-out is not required: then lateness or early leave is not judged, and one punch is enough.
  const clockInRequired = shift?.timeTable.clockInRequired !== false;
  const clockOutRequired = shift?.timeTable.clockOutRequired !== false;
  // A timetable's "on time until" replaces the rule set's late grace for that shift.
  const lateGrace = window?.checkInEnd ? Math.max(0, minutesOf(window.checkInEnd.getTime() - window.start.getTime())) : (i.rules?.lateGraceMinutes ?? 0);
  // A timetable's "can leave from" replaces the rule set's early grace for that shift.
  const earlyGrace = window?.leaveFrom ? Math.max(0, minutesOf(window.end.getTime() - window.leaveFrom.getTime())) : (i.rules?.earlyGraceMinutes ?? 0);
  const rawLate = judged && clockInRequired && presenceStart !== null ? minutesOf(presenceStart - window.start.getTime()) : 0;
  const rawEarly = judged && clockOutRequired && presenceEnd !== null ? minutesOf(window.end.getTime() - presenceEnd) : 0;
  // While the day runs, the latest punch is not a check-out yet, so nobody has "left early".
  const open = i.now.getTime() < (window ? window.latest.getTime() : dayEnd);
  const late = rawLate > lateGrace ? rawLate : 0;
  const early = !open && rawEarly > earlyGrace ? rawEarly : 0;

  if (firstIn) {
    const parts = [`First in ${localTimeOf(firstIn, tz)}`, lastOut ? `last out ${localTimeOf(lastOut, tz)}` : "no check-out"];
    if (stays.length > 0) parts.push(`worked ${formatMinutes(worked)}`, `break ${formatMinutes(brk.minutes)} (${brk.from})`);
    trace.push({ step: "TIMES", text: parts.join(", ") + ".", quiet: true });
  } else if (training.length) {
    trace.push({ step: "TIMES", text: `No punches, but ${formatMinutes(worked)} of approved training counts as worked.` });
  }
  if (judged && rawLate > 0) {
    trace.push({
      step: "TIMES",
      text: late > 0 ? `Late by ${formatMinutes(late)}.` : `Late by ${formatMinutes(rawLate)}, within the ${lateGrace} min grace: not counted.`,
      quiet: late > 0,
    });
  }
  if (judged && rawEarly > 0 && !open) {
    trace.push({
      step: "TIMES",
      text:
        early > 0
          ? `Left ${formatMinutes(early)} early.`
          : `Left ${formatMinutes(rawEarly)} early, within the ${earlyGrace} min grace: not counted.`,
      quiet: early > 0,
    });
  }

  // The shift's length without its scheduled breaks.
  const planned = window
    ? Math.max(0, minutesOf(window.end.getTime() - window.start.getTime()) - breakMinutes(i, [], [window.start.getTime(), window.end.getTime()]).minutes)
    : 0;
  // What the day asks for. A flexible timetable asks for its required hours, not its whole window.
  const scheduled = !shift || i.dayType !== "WORKING" ? 0 : flexible ? (shift.timeTable.fullDayMinutes ?? 0) : planned;

  const row = (status: DayStatus, why: string, opts: { leaveId?: string } = {}): AttendanceOutcome => {
    // An absent day earns no overtime, whatever was punched.
    const overtime = status === "ABSENT" ? 0 : overtimeFor(i, workSpans, worked, window, trace);
    trace.push({ step: "STATUS", text: `${DAY_STATUS_LABEL[status]}: ${why}${open ? " The day is still running, so this can change." : ""}` });
    return {
      kind: "ROW",
      trace,
      punches: verdicts,
      result: {
        status,
        dayType: i.dayType,
        provisional: open,
        shiftOver: open && window !== null && i.now.getTime() >= window.end.getTime(),
        firstInAt: firstIn,
        lastOutAt: lastOut,
        scheduledMinutes: scheduled,
        workedMinutes: worked,
        breakMinutes: brk.minutes,
        lateMinutes: late,
        earlyLeaveMinutes: early,
        overtimeMinutes: overtime,
        overtimeLevels: splitLevels(overtime, i.rules?.otLevels[otKindOf(i.dayType)]),
        leaveRequestId: opts.leaveId ?? null,
        shiftId: shift?.shiftId ?? null,
        ruleSetId: i.ruleSetId,
      },
    };
  };

  // 6. Status: the first rule that matches wins.
  if (i.dayType === "HOLIDAY") return row("HOLIDAY", `${i.holidayName ?? "Holiday"}.`);
  if (i.dayType === "WEEKEND") return row("WEEKEND", "weekend day.");
  if (leave) return row("LEAVE", "approved leave covers this day.", { leaveId: leave.id });
  // Checked in but no check-out: never "present", on a day with a shift or without one.
  const noCheckout = used.length > 0 && lastOut === null && training.length === 0;
  const missingCheckout = (): AttendanceOutcome => {
    if (open) return row("INCOMPLETE", "checked in, not checked out yet.");
    const result = i.rules?.missingCheckoutResult ?? "INCOMPLETE";
    return row(result, result === "ABSENT" ? "checked in but never checked out; the rules count that as absent." : "checked in but never checked out.");
  };
  if (!shift) {
    if (used.length === 0) return skip("NO_SHIFT");
    return noCheckout ? missingCheckout() : row("PRESENT", "punched in and out on a day with no shift.");
  }
  const hasPresence = used.length > 0 || training.length > 0;
  if (!hasPresence) return open ? row("NOT_IN", "no punch yet; the shift has not finished.") : row("ABSENT", "no punches on a working day.");
  if (noCheckout) {
    return clockOutRequired
      ? missingCheckout()
      : row("PRESENT", "punched in; this timetable does not require a check-out.");
  }

  // Hours worked decide the day, from the timetable: a full day needs its working time (or the
  // timetable's own "full day" minutes), a half day half of that. While the day runs the result is
  // provisional: worked time only grows with later punches, so the status can only get better.
  const dayHours = shift.timeTable;
  // Switched off on the timetable: in and out is enough, however long the day was.
  if (dayHours.dayHoursRequired === false && !flexible) {
    return row("PRESENT", `worked ${formatMinutes(worked)}; this timetable does not judge the day by hours worked.`);
  }
  const full = dayHours.fullDayMinutes ?? planned;
  const half = dayHours.halfDayMinutes ?? Math.round(full / 2);
  if (worked >= full) return row("PRESENT", `worked ${formatMinutes(worked)}; a full day needs ${formatMinutes(full)}.`);
  if (worked >= half) {
    return row("HALF_DAY", `worked ${formatMinutes(worked)}; a full day needs ${formatMinutes(full)}, a half day ${formatMinutes(half)}.`);
  }
  return row("ABSENT", `worked ${formatMinutes(worked)}; a half day needs at least ${formatMinutes(half)}.`);
}

// ── API shapes (shared by the API and the web app) ──────────────────

/** A result as sent over the API: instants as ISO strings. */
export type DayResultView = Omit<DayResult, "firstInAt" | "lastOutAt" | "overtimeLevels"> & {
  firstInAt: string | null;
  lastOutAt: string | null;
};

/** One saved daily attendance row with names for display. */
export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  workDate: string;
  branchId: string;
  branchName: string | null;
  /** Branch time zone: show first in and last out in it. */
  timeZone: string;
  departmentName: string | null;
  shiftName: string | null;
  status: DayStatus;
  dayType: DayType;
  provisional: boolean;
  shiftOver: boolean;
  firstInAt: string | null;
  lastOutAt: string | null;
  workedMinutes: number;
  breakMinutes: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  calculatedAt: string;
}

export interface AttendancePage {
  items: AttendanceRecord[];
  total: number;
  page: number;
  pageSize: number;
  /** Days per status for the whole filter (not just this page). */
  summary: Partial<Record<DayStatus, number>>;
  /** Totals for the whole filter, ignoring the status filter like `summary`. */
  totals: { lateDays: number; workedMinutes: number };
}

/** "How was this day worked out": the saved row next to a fresh calculation, with every step. */
export interface DayCheck {
  employee: { id: string; name: string; code: string };
  workDate: string;
  timeZone: string;
  stored: AttendanceRecord | null;
  fresh: { kind: "ROW"; result: DayResultView } | { kind: "SKIP"; reason: SkipReason };
  /** The saved row matches a fresh calculation. */
  upToDate: boolean;
  /** The day is waiting on the recalculation queue. */
  queued: boolean;
  shift: { name: string; startTime: string; endTime: string; crossesMidnight: boolean; fromRoster: boolean } | null;
  ruleSetName: string | null;
  trace: TraceStep[];
  punches: (PunchVerdict & { localTime: string; localDate: string })[];
}

export interface AttendanceQueueStatus {
  pending: number;
  /** All days that failed at least once (the `failed` list shows only the first few). */
  failedCount: number;
  failed: { employeeId: string; employeeName: string; workDate: string; attempts: number; lastError: string }[];
  /** Last date queued for everyone by the nightly sweep. */
  sweptThrough: string | null;
}

/** Longest range a list or a recalculation may cover. */
export const MAX_ATTENDANCE_RANGE_DAYS = 93;

/**
 * One message on the live attendance stream (`GET /attendance/stream`). It only says
 * what changed; the browser then refetches through the normal guarded endpoints.
 */
export interface AttendanceLiveMessage {
  /** Employee-days whose saved result changed (only people the viewer may see). */
  days: { employeeId: string; workDate: string }[];
  /** The recalculation queue changed (pending or failed counts). */
  queue: boolean;
  /** Too many changes to list: refetch everything shown. */
  refetchAll: boolean;
}

/** Above this many changed days in one message, the stream sends `refetchAll` instead. */
export const LIVE_MAX_DAYS_PER_MESSAGE = 500;

/** Does the saved row say the same as a fresh result? */
export function sameResult(stored: AttendanceRecord | null, fresh: DayCheck["fresh"]): boolean {
  if (fresh.kind === "SKIP") return stored === null;
  if (!stored) return false;
  const r = fresh.result;
  return (
    stored.status === r.status &&
    stored.dayType === r.dayType &&
    stored.provisional === r.provisional &&
    stored.shiftOver === r.shiftOver &&
    stored.firstInAt === r.firstInAt &&
    stored.lastOutAt === r.lastOutAt &&
    stored.workedMinutes === r.workedMinutes &&
    stored.breakMinutes === r.breakMinutes &&
    stored.lateMinutes === r.lateMinutes &&
    stored.earlyLeaveMinutes === r.earlyLeaveMinutes &&
    stored.overtimeMinutes === r.overtimeMinutes
  );
}
