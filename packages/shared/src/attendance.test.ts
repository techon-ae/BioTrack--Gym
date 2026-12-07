import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeDay,
  type AttendanceInput,
  type AttendanceOutcome,
  type AttendancePunch,
  type DayResult,
  type ShiftDay,
} from "./attendance.ts";
import { addDays, timeTableWindowProblem, zonedTimeToUtc } from "./shifts.ts";
import type { RuleSetSettings } from "./rules.ts";

const TZ = "Asia/Kolkata";
const D = "2026-03-10"; // a Tuesday
const at = (date: string, time: string, tz = TZ) => zonedTimeToUtc(date, time, tz);

const RULES: RuleSetSettings = {
  weekendDays: [0, 6],
  weekendColor: null,
  overtimeMode: "DISABLED",
  compensateEnabled: false,
  workdayOtEnabled: true,
  workdayOtMinMinutes: null,
  workdayOtMaxMinutes: null,
  weekendOtEnabled: false,
  weekendOtMinMinutes: null,
  weekendOtMaxMinutes: null,
  holidayOtEnabled: false,
  holidayOtMinMinutes: null,
  holidayOtMaxMinutes: null,
  weeklyOtEnabled: false,
  weeklyOtMinMinutes: null,
  weeklyOtMaxMinutes: null,
  otRoundUnit: null,
  otRoundMode: "DOWN",
  otLevels: {},
  lateHalfDayFromMin: null,
  lateFullDayFromMin: null,
  earlyHalfDayFromMin: null,
  earlyFullDayFromMin: null,
  lateGraceMinutes: 0,
  earlyGraceMinutes: 0,
  missingCheckoutResult: "INCOMPLETE",
  punchPairing: "FIRST_LAST",
  webPunch: "OFF",
  alertLateLimit: null,
  alertEarlyLeaveLimit: null,
  alertAbsenceLimit: null,
  alertFrequency: "NONE",
  alertWeekday: null,
  alertMonthDay: null,
};

const GENERAL: ShiftDay = {
  shiftId: "s-general",
  shiftName: "General",
  timeTable: { startTime: "09:00", endTime: "17:00", crossesMidnight: false },
  breaks: [{ startTime: "13:00", endTime: "14:00" }],
};

const NIGHT: ShiftDay = {
  shiftId: "s-night",
  shiftName: "Night",
  timeTable: { startTime: "22:00", endTime: "06:00", crossesMidnight: true },
  breaks: [{ startTime: "02:00", endTime: "02:30" }],
};

let nextId = 1;
const punch = (date: string, time: string, extra: Partial<AttendancePunch> = {}): AttendancePunch => ({
  id: nextId++,
  at: at(date, time),
  state: "UNKNOWN",
  source: "DEVICE_PULL",
  requestStatus: null,
  ...extra,
});

function input(over: Partial<AttendanceInput> = {}, rules: Partial<RuleSetSettings> = {}): AttendanceInput {
  return {
    workDate: D,
    timeZone: TZ,
    now: at(addDays(D, 3), "12:00"),
    employee: { joinDate: null, endDate: null },
    shifts: { prev: GENERAL, day: GENERAL, next: GENERAL },
    dayType: "WORKING",
    holidayName: null,
    ruleSetId: "r-global",
    ruleSetName: "Global rules",
    rules: { ...RULES, ...rules },
    requests: [],
    punches: [],
    ...over,
  };
}

function rowOf(o: AttendanceOutcome): DayResult {
  assert.equal(o.kind, "ROW", o.kind === "SKIP" ? `skipped: ${o.reason}` : "");
  return (o as Extract<AttendanceOutcome, { kind: "ROW" }>).result;
}

const dayPunches = (...times: string[]) => times.map((t) => punch(D, t));

test("on time: present, scheduled break deducted", () => {
  const r = rowOf(computeDay(input({ punches: dayPunches("08:55", "17:02") })));
  assert.equal(r.status, "PRESENT");
  assert.equal(r.lateMinutes, 0);
  assert.equal(r.earlyLeaveMinutes, 0);
  assert.equal(r.breakMinutes, 60);
  assert.equal(r.workedMinutes, 8 * 60 + 7 - 60);
  assert.equal(r.provisional, false);
  assert.equal(r.shiftId, "s-general");
});

test("break punches replace the scheduled break", () => {
  const punches = [
    punch(D, "09:00"),
    punch(D, "13:00", { state: "BREAK_OUT" }),
    punch(D, "13:20", { state: "BREAK_IN" }),
    punch(D, "17:00"),
  ];
  const r = rowOf(computeDay(input({ punches })));
  assert.equal(r.breakMinutes, 20);
  assert.equal(r.workedMinutes, 8 * 60 - 20);
});

test("night shift belongs to the day it started", () => {
  const punches = [punch(D, "21:58"), punch(addDays(D, 1), "06:03")];
  const shifts = { prev: NIGHT, day: NIGHT, next: NIGHT };
  const start = rowOf(computeDay(input({ shifts, punches })));
  assert.equal(start.status, "PRESENT");
  assert.equal(start.breakMinutes, 30);
  assert.equal(start.workedMinutes, 8 * 60 + 5 - 30);

  const nextDay = computeDay(input({ workDate: addDays(D, 1), shifts, punches }));
  assert.equal(rowOf(nextDay).status, "ABSENT");
  assert.ok(nextDay.punches.every((p) => p.reason === "OTHER_DAY" && p.belongsTo === D));
});

test("a check-in late in the evening for a shift starting after midnight belongs to the next day", () => {
  const early: ShiftDay = { ...GENERAL, shiftName: "Early", timeTable: { startTime: "00:30", endTime: "08:30", crossesMidnight: false }, breaks: [] };
  const punches = [punch(D, "23:40"), punch(addDays(D, 1), "08:31")];
  const next = rowOf(computeDay(input({ workDate: addDays(D, 1), shifts: { prev: null, day: early, next: early }, punches })));
  assert.equal(next.status, "PRESENT");
  assert.equal(next.lateMinutes, 0);
  assert.equal(next.firstInAt?.toISOString(), at(D, "23:40").toISOString());

  const sameEvening = computeDay(input({ shifts: { prev: null, day: null, next: early }, punches }));
  assert.equal(sameEvening.kind, "SKIP");
});

test("hours worked decide the day: full, half or absent (from the timetable)", () => {
  // 09:00 to 17:00 with a 13:00 to 14:00 break: 7 h is a full day, 3 h 30 a half day.
  const full = rowOf(computeDay(input({ punches: dayPunches("09:00", "17:00") })));
  assert.equal(full.status, "PRESENT");

  const late = rowOf(computeDay(input({ punches: dayPunches("09:45", "17:00") })));
  assert.equal(late.status, "HALF_DAY");
  assert.equal(late.lateMinutes, 45);

  const short = rowOf(computeDay(input({ punches: dayPunches("09:00", "09:20") }, { overtimeMode: "AUTO" })));
  assert.equal(short.status, "ABSENT");
  assert.equal(short.overtimeMinutes, 0);

  // A timetable can ask for fewer hours: 6 h is a full day here.
  const relaxed = { ...GENERAL, timeTable: { ...GENERAL.timeTable, fullDayMinutes: 360 } };
  const ok = rowOf(computeDay(input({ shifts: { prev: null, day: relaxed, next: null }, punches: dayPunches("09:45", "17:00") })));
  assert.equal(ok.status, "PRESENT");
});

test("a day still running is judged by the hours worked so far, and can only improve", () => {
  // 09:00 to 17:00, 13:00 to 14:00 break: 7 h worked is a full day, 3 h 30 a half day.
  const so = (now: string, ...times: string[]) => rowOf(computeDay(input({ now: at(D, now), punches: times.map((t) => punch(D, t)) })));

  // 1065: punched 08:56, 09:17 and 10:44. Under the half-day minimum so far, and no early leave is claimed.
  const a1 = so("10:45", "08:56", "09:17", "10:44");
  assert.equal(a1.status, "ABSENT");
  assert.equal(a1.provisional, true);
  assert.equal(a1.earlyLeaveMinutes, 0);

  // More punches add worked time: past the half-day minimum, then a full day.
  assert.equal(so("15:05", "09:00", "15:00").status, "HALF_DAY");
  assert.equal(so("17:05", "09:00", "17:00").status, "PRESENT");

  // Only a check-in so far: waiting for the check-out, not judged on hours.
  assert.equal(so("10:00", "09:00").status, "INCOMPLETE");
});

test("grace: lateness inside the grace counts as 0, beyond it counts in full", () => {
  const inside = rowOf(computeDay(input({ punches: dayPunches("09:10", "17:00") }, { lateGraceMinutes: 15 })));
  assert.equal(inside.lateMinutes, 0);
  const beyond = rowOf(computeDay(input({ punches: dayPunches("09:20", "17:00") }, { lateGraceMinutes: 15 })));
  assert.equal(beyond.lateMinutes, 20);
  const earlyInside = rowOf(computeDay(input({ punches: dayPunches("09:00", "16:55") }, { earlyGraceMinutes: 5 })));
  assert.equal(earlyInside.earlyLeaveMinutes, 0);
});

test("leaving early: half day threshold", () => {
  const r = rowOf(computeDay(input({ punches: dayPunches("09:00", "15:30") }, { earlyHalfDayFromMin: 60 })));
  assert.equal(r.status, "HALF_DAY");
  assert.equal(r.earlyLeaveMinutes, 90);
});

test("approved leave gives LEAVE; a holiday wins over leave", () => {
  const leave = { id: "req-leave", type: "LEAVE" as const, startAt: at(D, "00:00"), endAt: at(addDays(D, 1), "00:00") };
  const r = rowOf(computeDay(input({ requests: [leave] })));
  assert.equal(r.status, "LEAVE");
  assert.equal(r.leaveRequestId, "req-leave");

  const h = rowOf(computeDay(input({ requests: [leave], dayType: "HOLIDAY", holidayName: "Holi" })));
  assert.equal(h.status, "HOLIDAY");
  assert.equal(h.leaveRequestId, null);
});

test("leave on the day before does not touch this day", () => {
  const leave = { id: "req-leave", type: "LEAVE" as const, startAt: at(addDays(D, -1), "00:00"), endAt: at(D, "00:00") };
  assert.equal(rowOf(computeDay(input({ requests: [leave] }))).status, "ABSENT");
});

test("working on a holiday: all time is overtime, within the limits", () => {
  const base = { dayType: "HOLIDAY" as const, holidayName: "Holi", punches: dayPunches("09:00", "17:00") };
  const capped = rowOf(computeDay(input(base, { overtimeMode: "AUTO", holidayOtEnabled: true, holidayOtMinMinutes: 60, holidayOtMaxMinutes: 240 })));
  assert.equal(capped.status, "HOLIDAY");
  assert.equal(capped.workedMinutes, 420);
  assert.equal(capped.overtimeMinutes, 240);
  assert.equal(capped.lateMinutes, 0);

  const belowMin = rowOf(computeDay(input(base, { overtimeMode: "AUTO", holidayOtEnabled: true, holidayOtMinMinutes: 600 })));
  assert.equal(belowMin.overtimeMinutes, 0);
});

test("weekend with weekend overtime off: no overtime", () => {
  const r = rowOf(computeDay(input({ dayType: "WEEKEND", punches: dayPunches("09:00", "17:00") }, { overtimeMode: "AUTO" })));
  assert.equal(r.status, "WEEKEND");
  assert.equal(r.overtimeMinutes, 0);
});

test("a manual punch counts only while its request is approved", () => {
  const revoked = computeDay(
    input({ punches: [punch(D, "09:00"), punch(D, "17:00", { source: "MANUAL", requestStatus: "REVOKED" })] })
  );
  assert.equal(rowOf(revoked).status, "INCOMPLETE");
  assert.equal(revoked.punches.find((p) => p.source === "MANUAL")?.reason, "NOT_APPROVED");

  const approved = rowOf(
    computeDay(input({ punches: [punch(D, "09:00"), punch(D, "17:00", { source: "MANUAL", requestStatus: "APPROVED" })] }))
  );
  assert.equal(approved.status, "PRESENT");
});

test("missing check-out follows the rule: incomplete or absent", () => {
  assert.equal(rowOf(computeDay(input({ punches: dayPunches("09:00") }))).status, "INCOMPLETE");
  const absent = rowOf(computeDay(input({ punches: dayPunches("09:00") }, { missingCheckoutResult: "ABSENT" })));
  assert.equal(absent.status, "ABSENT");
  assert.equal(absent.lastOutAt, null);
});

test("a day still running: nothing yet, or a provisional row", () => {
  const now = at(D, "10:00");
  const none = rowOf(computeDay(input({ now })));
  assert.equal(none.status, "NOT_IN");
  assert.equal(none.provisional, true);

  const started = rowOf(computeDay(input({ now, punches: dayPunches("09:05") })));
  assert.equal(started.status, "INCOMPLETE");
  assert.equal(started.provisional, true);
});

test("future days, days before joining and after the last day are skipped", () => {
  const reason = (o: AttendanceOutcome) => (o.kind === "SKIP" ? o.reason : null);
  assert.equal(reason(computeDay(input({ now: at(addDays(D, -1), "12:00") }))), "FUTURE");
  assert.equal(reason(computeDay(input({ employee: { joinDate: addDays(D, 1), endDate: null } }))), "BEFORE_JOIN");
  assert.equal(reason(computeDay(input({ employee: { joinDate: null, endDate: addDays(D, -1) } }))), "AFTER_END");
  assert.equal(rowOf(computeDay(input({ employee: { joinDate: D, endDate: D } }))).status, "ABSENT");
});

test("daylight saving: a night shift over the spring change works one hour less", () => {
  const tz = "Europe/London";
  const night: ShiftDay = { ...NIGHT, breaks: [] };
  const date = "2026-03-28"; // clocks go forward at 01:00 on 29 March
  const r = rowOf(
    computeDay(
      input({
        workDate: date,
        timeZone: tz,
        now: at("2026-04-01", "12:00", tz),
        shifts: { prev: night, day: night, next: night },
        punches: [
          { id: 900, at: at(date, "22:00", tz), state: "UNKNOWN", source: "DEVICE_PUSH", requestStatus: null },
          { id: 901, at: at("2026-03-29", "06:00", tz), state: "UNKNOWN", source: "DEVICE_PUSH", requestStatus: null },
        ],
      })
    )
  );
  assert.equal(r.workedMinutes, 7 * 60);
  assert.equal(r.lateMinutes, 0);
  assert.equal(r.earlyLeaveMinutes, 0);
});

test("the same punch from two devices counts once", () => {
  const twice = [punch(D, "09:00"), { ...punch(D, "09:00"), at: new Date(at(D, "09:00").getTime() + 20_000) }, punch(D, "17:00")];
  const o = computeDay(input({ punches: twice }));
  assert.equal(o.punches.filter((p) => p.reason === "DUPLICATE").length, 1);
  assert.equal(rowOf(o).workedMinutes, 7 * 60);
});

test("no shift: punches give PRESENT, no punches give no row", () => {
  const noShift = { shifts: { prev: null, day: null, next: null } };
  const r = rowOf(computeDay(input({ ...noShift, punches: dayPunches("10:00", "15:00") })));
  assert.equal(r.status, "PRESENT");
  assert.equal(r.lateMinutes, 0);
  assert.equal(r.workedMinutes, 300);
  const none = computeDay(input(noShift));
  assert.equal(none.kind === "SKIP" && none.reason, "NO_SHIFT");
});

test("no check-out is incomplete, never present, with or without a shift", () => {
  const noShift = { shifts: { prev: null, day: null, next: null } };
  const lone = rowOf(computeDay(input({ ...noShift, punches: [punch(D, "10:00")] })));
  assert.equal(lone.status, "INCOMPLETE");
  const rescan = rowOf(computeDay(input({ ...noShift, punches: [punch(D, "10:00"), punch(D, "10:02")] })));
  assert.equal(rescan.status, "INCOMPLETE", "a punch 2 minutes later is a re-scan, not a check-out");
  assert.equal(rescan.workedMinutes, 0);
  const real = rowOf(computeDay(input({ ...noShift, punches: [punch(D, "10:00"), punch(D, "10:06")] })));
  assert.equal(real.status, "PRESENT");
});

// Punch limits: earliest check-in 07:00, on time until 09:05, latest check-out 19:00 around a 09:00 to 17:00 shift.
const WINDOWED: ShiftDay = {
  ...GENERAL,
  breaks: [],
  timeTable: { ...GENERAL.timeTable, checkInStart: "07:00", checkInEnd: "09:05", checkOutEnd: "19:00" },
};
const windowed = (punches: AttendancePunch[]) => input({ shifts: { prev: null, day: WINDOWED, next: null }, punches });

test("on time until: later than it is late by the full minutes", () => {
  const r = rowOf(computeDay(windowed([punch(D, "09:20"), punch(D, "16:30")])));
  assert.equal(r.lateMinutes, 20);
  assert.equal(r.earlyLeaveMinutes, 30);
  const veryLate = rowOf(computeDay(windowed([punch(D, "11:30"), punch(D, "17:00")])));
  assert.equal(veryLate.firstInAt?.getTime(), at(D, "11:30").getTime());
  assert.equal(veryLate.lateMinutes, 150);
});

test("on time until: up to it counts as on time", () => {
  const r = rowOf(computeDay(windowed([punch(D, "09:04"), punch(D, "17:00")])));
  assert.equal(r.lateMinutes, 0);
  const justLate = rowOf(computeDay(windowed([punch(D, "09:06"), punch(D, "17:00")])));
  assert.equal(justLate.lateMinutes, 6);
});

test("punch limits: a punch before the earliest check-in or after the latest check-out is ignored", () => {
  const o = computeDay(windowed([punch(D, "06:00"), punch(D, "09:00"), punch(D, "17:00"), punch(D, "20:30")]));
  const r = rowOf(o);
  assert.equal(r.firstInAt?.getTime(), at(D, "09:00").getTime());
  assert.equal(r.lastOutAt?.getTime(), at(D, "17:00").getTime());
  assert.equal(o.punches.filter((p) => p.reason === "OUTSIDE_WINDOW").length, 2);
});

test("punch limits: they are checked against the shift", () => {
  const base = { startTime: "09:00", endTime: "17:00", crossesMidnight: false };
  assert.equal(timeTableWindowProblem({ ...base, checkInStart: "07:00", checkInEnd: "09:05", checkOutEnd: "19:00" }), null);
  assert.equal(timeTableWindowProblem(base), null);
  assert.match(timeTableWindowProblem({ ...base, checkInStart: "09:30" }) ?? "", /at or before the start/);
  assert.match(timeTableWindowProblem({ ...base, checkInEnd: "08:50" }) ?? "", /at or after the start/);
  assert.match(timeTableWindowProblem({ ...base, checkInEnd: "17:00" }) ?? "", /before the end/);
  assert.match(timeTableWindowProblem({ ...base, checkOutEnd: "16:00" }) ?? "", /at or after the end/);
});

test("punch limits work across midnight: a 22:00 to 06:00 night shift", () => {
  const night: ShiftDay = {
    ...NIGHT,
    breaks: [],
    timeTable: { ...NIGHT.timeTable, checkInStart: "20:00", checkInEnd: "22:05", checkOutEnd: "08:00" },
  };
  const run = (inTime: string) =>
    rowOf(computeDay(input({ shifts: { prev: null, day: night, next: null }, punches: [punch(D, inTime), punch(addDays(D, 1), "06:10")] })));
  assert.equal(run("21:45").lateMinutes, 0);
  assert.equal(run("22:30").lateMinutes, 30);
});

test("overtime: automatic after the shift end, approved overtime clipped to time worked", () => {
  const auto = rowOf(computeDay(input({ punches: dayPunches("09:00", "18:00") }, { overtimeMode: "AUTO" })));
  assert.equal(auto.overtimeMinutes, 60);

  const ot = { id: "req-ot", type: "OVERTIME" as const, startAt: at(D, "17:00"), endAt: at(D, "20:00") };
  const approval = rowOf(computeDay(input({ requests: [ot], punches: dayPunches("09:00", "18:30") }, { overtimeMode: "APPROVAL" })));
  assert.equal(approval.overtimeMinutes, 90);

  const off = rowOf(computeDay(input({ requests: [ot], punches: dayPunches("09:00", "18:30") })));
  assert.equal(off.overtimeMinutes, 0);
});

test("overtime: working-day limits cap a forgotten check-out and ignore tiny extras", () => {
  const late = rowOf(computeDay(input({ punches: dayPunches("09:00", "21:00") }, { overtimeMode: "AUTO", workdayOtMaxMinutes: 120 })));
  assert.equal(late.overtimeMinutes, 120);
  const tiny = rowOf(computeDay(input({ punches: dayPunches("09:00", "17:10") }, { overtimeMode: "AUTO", workdayOtMinMinutes: 30 })));
  assert.equal(tiny.overtimeMinutes, 0);
  const ot = { id: "req-ot2", type: "OVERTIME" as const, startAt: at(D, "17:00"), endAt: at(D, "22:00") };
  const approved = rowOf(computeDay(input({ requests: [ot], punches: dayPunches("09:00", "21:00") }, { overtimeMode: "APPROVAL", workdayOtMaxMinutes: 120 })));
  assert.equal(approved.overtimeMinutes, 120);
});

test("overtime: approved time inside the shift is normal work, not overtime", () => {
  const inside = { id: "req-ot3", type: "OVERTIME" as const, startAt: at(D, "15:00"), endAt: at(D, "18:00") };
  const r = rowOf(computeDay(input({ requests: [inside], punches: dayPunches("09:00", "18:30") }, { overtimeMode: "APPROVAL" })));
  assert.equal(r.overtimeMinutes, 60);
});

test("unscheduled time: early in and late out follow the timetable's settings", () => {
  const side = (enabled: boolean, minMinutes: number, countMinimum: boolean) => ({ enabled, minMinutes, countMinimum });
  const run = (unscheduled: object | null, ...times: string[]) =>
    rowOf(
      computeDay(
        input(
          { shifts: { prev: null, day: { ...GENERAL, timeTable: { ...GENERAL.timeTable, unscheduled } as never }, next: null }, punches: dayPunches(...(times as [string, string?])) },
          { overtimeMode: "AUTO" }
        )
      )
    );
  // Shift is 09:00 to 17:00. Came 08:00 (60 min early), left 18:00 (60 min late).
  const both = { earlyIn: side(true, 0, true), lateOut: side(true, 0, true) };
  assert.equal(run(both, "08:00", "18:00").overtimeMinutes, 120);
  // Early in off: only the late part counts. Not set at all: the old rule, late out only.
  assert.equal(run({ ...both, earlyIn: side(false, 0, true) }, "08:00", "18:00").overtimeMinutes, 60);
  assert.equal(run(null, "08:00", "18:00").overtimeMinutes, 60);
  // Minimum 30: below it counts as nothing; at or above it, all (count minimum on) or the excess (off).
  assert.equal(run({ ...both, earlyIn: side(true, 90, true) }, "08:00", "18:00").overtimeMinutes, 60);
  assert.equal(run({ earlyIn: side(true, 30, true), lateOut: side(false, 0, true) }, "08:00", "18:00").overtimeMinutes, 60);
  assert.equal(run({ earlyIn: side(true, 30, false), lateOut: side(false, 0, true) }, "08:00", "18:00").overtimeMinutes, 30);
});

test("clock-in / clock-out not required on a timetable", () => {
  const withTt = (patch: object): ShiftDay => ({ ...GENERAL, timeTable: { ...GENERAL.timeTable, ...patch } });
  const run = (patch: object, ...times: string[]) =>
    rowOf(computeDay(input({ shifts: { prev: null, day: withTt(patch), next: null }, punches: dayPunches(...(times as [string, string?])) })));
  // One punch, check-out required (default): the rules' missing check-out result applies.
  assert.equal(run({}, "09:00").status, "INCOMPLETE");
  // One punch, check-out not required: present.
  assert.equal(run({ clockOutRequired: false }, "09:00").status, "PRESENT");
  // Late, check-in not required: never late.
  assert.equal(run({}, "11:00", "18:00").lateMinutes > 0, true);
  assert.equal(run({ clockInRequired: false }, "11:00", "18:00").lateMinutes, 0);
  // Early leave, check-out not required: not judged.
  assert.equal(run({ clockOutRequired: false }, "09:00", "15:00").earlyLeaveMinutes, 0);
});

test("approved training counts as presence", () => {
  const training = { id: "req-tr", type: "TRAINING" as const, startAt: at(D, "09:00"), endAt: at(D, "17:00") };
  const r = rowOf(computeDay(input({ requests: [training] })));
  assert.equal(r.status, "PRESENT");
  assert.equal(r.workedMinutes, 480);
  assert.equal(r.firstInAt, null);
});

test("every result keeps the safety rules (random punches)", () => {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const states = ["UNKNOWN", "CHECK_IN", "CHECK_OUT", "BREAK_OUT", "BREAK_IN"] as const;
  for (let run = 0; run < 300; run++) {
    const count = Math.floor(rand() * 6);
    const punches: AttendancePunch[] = [];
    for (let k = 0; k < count; k++) {
      const offset = Math.floor(rand() * 36 * 60) - 6 * 60; // from 18:00 the day before to 06:00 the day after
      punches.push({
        id: run * 10 + k,
        at: new Date(at(D, "00:00").getTime() + offset * 60_000),
        state: states[Math.floor(rand() * states.length)],
        source: rand() < 0.2 ? "MANUAL" : "DEVICE_PULL",
        requestStatus: rand() < 0.5 ? "APPROVED" : "REVOKED",
      });
    }
    const o = computeDay(input({ punches }, { overtimeMode: rand() < 0.5 ? "AUTO" : "APPROVAL", lateHalfDayFromMin: 30 }));
    if (o.kind === "SKIP") continue;
    const r = o.result;
    for (const m of [r.workedMinutes, r.breakMinutes, r.lateMinutes, r.earlyLeaveMinutes, r.overtimeMinutes]) {
      assert.ok(Number.isInteger(m) && m >= 0, `minutes must be whole and not negative: ${m}`);
    }
    if (r.firstInAt && r.lastOutAt) assert.ok(r.lastOutAt >= r.firstInAt);
    assert.equal(r.status === "LEAVE", r.leaveRequestId !== null);
    assert.ok(o.trace.length > 0);
  }
});

test("earliest check-out: a last punch before it is not a check-out", () => {
  // 09:00 to 17:00 shift, check-out counts from 16:00.
  const shift = { ...GENERAL, timeTable: { ...GENERAL.timeTable, checkOutStart: "16:00" } };
  const run = (now: string, ...times: string[]) =>
    rowOf(computeDay(input({ shifts: { prev: null, day: shift, next: null }, now: at(D, now), punches: times.map((t) => punch(D, t)) })));

  // Punched 09:00 and 10:44: the 10:44 punch is not a check-out yet.
  const mid = run("18:00", "09:00", "10:44");
  assert.equal(mid.lastOutAt, null);
  assert.equal(mid.status, "INCOMPLETE");

  // A punch at 17:02 is a check-out.
  const done = run("18:00", "09:00", "17:02");
  assert.equal(done.lastOutAt?.getTime(), at(D, "17:02").getTime());
  assert.equal(done.status, "PRESENT");
});

test("flexible hours: any start works, 8 h is a full day, never late, overtime is beyond the hours required", () => {
  // The day opens at 07:00 and closes at 20:00; 8 h must be worked.
  const FLEX: ShiftDay = {
    shiftId: "s-flex",
    shiftName: "Flexible",
    timeTable: { startTime: "07:00", endTime: "20:00", crossesMidnight: false, checkInStart: "07:00", checkOutEnd: "20:00", fullDayMinutes: 480, flexible: true },
    breaks: [],
  };
  const run = (rules: Partial<RuleSetSettings>, ...times: string[]) =>
    rowOf(computeDay(input({ shifts: { prev: null, day: FLEX, next: null }, punches: dayPunches(...times) }, rules)));

  // Starting at 11:00 and finishing at 19:00 is 8 h: present, not late, not early.
  const late = run({}, "11:00", "19:00");
  // The day asks for the required hours, not the whole 13 h window.
  assert.equal(late.scheduledMinutes, 480);
  assert.equal(late.status, "PRESENT");
  assert.equal(late.lateMinutes, 0);
  assert.equal(late.earlyLeaveMinutes, 0);

  // Early start, early finish is just as good.
  assert.equal(run({}, "07:10", "15:10").status, "PRESENT");

  // 4 h is a half day, less than that is absent.
  assert.equal(run({}, "09:00", "13:00").status, "HALF_DAY");
  assert.equal(run({}, "09:00", "10:00").status, "ABSENT");

  // Overtime (automatic) is the time beyond the 8 h required.
  const ot = run({ overtimeMode: "AUTO" }, "09:00", "19:30");
  assert.equal(ot.status, "PRESENT");
  assert.equal(ot.overtimeMinutes, 150);

  // A punch before the day opens is ignored.
  assert.equal(run({}, "05:00", "11:00", "19:00").firstInAt?.getTime(), at(D, "11:00").getTime());
});

test("can leave from: leaving at or after it is not early, before it the full early time counts", () => {
  const LEAVE: ShiftDay = { ...GENERAL, timeTable: { ...GENERAL.timeTable, leaveFrom: "16:50" } };
  const run = (out: string) =>
    rowOf(computeDay(input({ shifts: { prev: null, day: LEAVE, next: null }, punches: dayPunches("09:00", out) }, { earlyGraceMinutes: 0 })));
  assert.equal(run("16:55").earlyLeaveMinutes, 0);
  assert.equal(run("16:50").earlyLeaveMinutes, 0);
  assert.equal(run("16:30").earlyLeaveMinutes, 30);
  // It replaces the rule set's grace for this shift.
  const strict = rowOf(computeDay(input({ shifts: { prev: null, day: LEAVE, next: null }, punches: dayPunches("09:00", "16:40") }, { earlyGraceMinutes: 30 })));
  assert.equal(strict.earlyLeaveMinutes, 20);
  // It must sit inside the shift.
  assert.equal(timeTableWindowProblem({ ...GENERAL.timeTable, leaveFrom: "17:30" }), "Can leave from must be at or before the end time.");
  assert.equal(timeTableWindowProblem({ ...GENERAL.timeTable, leaveFrom: "08:00" }), "Can leave from must be after the start time.");
});

test("overtime is rounded, then split into the levels of the day's kind", () => {
  const rules = {
    overtimeMode: "AUTO" as const,
    otRoundUnit: 30,
    otRoundMode: "DOWN" as const,
    otLevels: { workday: { level1UpTo: 60, level2UpTo: null, rates: [1.25, 1.5, 2] as [number, number, number] } },
  };
  const r = rowOf(computeDay(input({ punches: dayPunches("09:00", "18:40") }, rules)));
  assert.equal(r.overtimeMinutes, 90);
  assert.deepEqual(r.overtimeLevels, [60, 30, 0]);
});

test("a timetable can end the next day after its start time (04:00 to 06:00 next day = 26 h)", () => {
  const long: ShiftDay = { shiftId: "s-long", shiftName: "Long duty", timeTable: { startTime: "04:00", endTime: "06:00", crossesMidnight: true }, breaks: [] };
  const punches = [punch(D, "03:55"), punch(addDays(D, 1), "06:05")];
  const r = rowOf(computeDay(input({ shifts: { prev: null, day: long, next: null }, punches })));
  assert.equal(r.status, "PRESENT");
  assert.equal(r.workedMinutes, 26 * 60 + 10);
  assert.equal(r.lateMinutes, 0);
  assert.equal(r.earlyLeaveMinutes, 0);
});

test("a timetable that does not judge by hours: in and out is a full day", () => {
  const relaxed: ShiftDay = { ...GENERAL, timeTable: { ...GENERAL.timeTable, dayHoursRequired: false } };
  const r = rowOf(computeDay(input({ shifts: { prev: relaxed, day: relaxed, next: relaxed }, punches: dayPunches("09:00", "10:00") })));
  assert.equal(r.status, "PRESENT");
  assert.equal(r.workedMinutes, 60);
  const judged = rowOf(computeDay(input({ punches: dayPunches("09:00", "10:00") })));
  assert.equal(judged.status, "ABSENT");
});

test("steps that only say nothing applied are marked quiet", () => {
  const absent = computeDay(input({ punches: [] }));
  const quiet = absent.trace.filter((t) => t.quiet).map((t) => t.step);
  assert.ok(quiet.includes("REQUESTS") && quiet.includes("PUNCHES"));
  assert.equal(absent.trace.at(-1)?.step, "STATUS");
  assert.ok(!absent.trace.at(-1)?.quiet);
});

test("required time: the shift without its break, nothing on a weekend, holiday or day with no shift", () => {
  const minutes = (over: Partial<AttendanceInput>) => rowOf(computeDay(input(over))).scheduledMinutes;
  assert.equal(minutes({}), 420);
  assert.equal(minutes({ dayType: "WEEKEND" }), 0);
  assert.equal(minutes({ dayType: "HOLIDAY" }), 0);
  assert.equal(minutes({ shifts: { prev: null, day: null, next: null }, punches: dayPunches("09:00", "17:00") }), 0);
});
