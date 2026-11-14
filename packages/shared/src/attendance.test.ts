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
  weekendOtEnabled: false,
  weekendOtMinMinutes: null,
  weekendOtMaxMinutes: null,
  holidayOtEnabled: false,
  holidayOtMinMinutes: null,
  holidayOtMaxMinutes: null,
  weeklyOtEnabled: false,
  weeklyOtMinMinutes: null,
  weeklyOtMaxMinutes: null,
  lateHalfDayFromMin: null,
  lateFullDayFromMin: null,
  earlyHalfDayFromMin: null,
  earlyFullDayFromMin: null,
  lateGraceMinutes: 0,
  earlyGraceMinutes: 0,
  missingCheckoutResult: "INCOMPLETE",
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

test("late arrival: half day and full day thresholds", () => {
  const rules = { lateHalfDayFromMin: 30, lateFullDayFromMin: 120 };
  const half = rowOf(computeDay(input({ punches: dayPunches("09:45", "17:00") }, rules)));
  assert.equal(half.status, "HALF_DAY");
  assert.equal(half.lateMinutes, 45);

  const full = rowOf(computeDay(input({ punches: dayPunches("11:30", "18:30") }, { ...rules, overtimeMode: "AUTO" })));
  assert.equal(full.status, "ABSENT");
  assert.equal(full.overtimeMinutes, 0);

  const fine = rowOf(computeDay(input({ punches: dayPunches("09:20", "17:00") }, rules)));
  assert.equal(fine.status, "PRESENT");
  assert.equal(fine.lateMinutes, 20);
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
  const none = computeDay(input({ now }));
  assert.equal(none.kind, "SKIP");
  assert.equal(none.kind === "SKIP" && none.reason, "NOT_STARTED");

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

// Punch windows: check-in 08:00 to 10:00, check-out 16:00 to 19:00 around a 09:00 to 17:00 shift.
const WINDOWED: ShiftDay = {
  ...GENERAL,
  breaks: [],
  timeTable: { ...GENERAL.timeTable, checkInStart: "08:00", checkInEnd: "10:00", checkOutStart: "16:00", checkOutEnd: "19:00" },
};
const windowed = (punches: AttendancePunch[]) => input({ shifts: { prev: null, day: WINDOWED, next: null }, punches });

test("punch windows: punches inside the windows give check-in, check-out, late and early leave", () => {
  const ok = rowOf(computeDay(windowed([punch(D, "09:20"), punch(D, "16:30")])));
  assert.equal(ok.status, "PRESENT");
  assert.equal(ok.lateMinutes, 20);
  assert.equal(ok.earlyLeaveMinutes, 30);
});

test("punch windows: a punch before check-in start or after check-out end is ignored", () => {
  const o = computeDay(windowed([punch(D, "07:00"), punch(D, "09:00"), punch(D, "17:00"), punch(D, "20:30")]));
  const r = rowOf(o);
  assert.equal(r.firstInAt?.getTime(), at(D, "09:00").getTime());
  assert.equal(r.lastOutAt?.getTime(), at(D, "17:00").getTime());
});

test("punch windows: arriving after the check-in end means no check-in", () => {
  const late = computeDay(windowed([punch(D, "10:30"), punch(D, "17:00")]));
  const r = rowOf(late);
  assert.equal(r.status, "ABSENT");
  assert.equal(r.firstInAt, null);
  assert.ok(late.punches.every((p) => p.reason === "OUTSIDE_WINDOW"));
});

test("punch windows: a punch before check-out start is not a check-out", () => {
  const r = rowOf(computeDay(windowed([punch(D, "09:00"), punch(D, "15:00")])));
  assert.equal(r.status, "INCOMPLETE");
  assert.equal(r.lastOutAt, null);
});

test("punch windows: check-in start and end are checked against the shift", () => {
  const base = { startTime: "09:00", endTime: "17:00", crossesMidnight: false };
  assert.equal(timeTableWindowProblem({ ...base, checkInStart: "08:00", checkInEnd: "10:00", checkOutStart: "16:00", checkOutEnd: "19:00" }), null);
  assert.equal(timeTableWindowProblem(base), null);
  assert.match(timeTableWindowProblem({ ...base, checkInStart: "09:30" }) ?? "", /at or before the start/);
  assert.match(timeTableWindowProblem({ ...base, checkInEnd: "18:00" }) ?? "", /before the end/);
  assert.match(timeTableWindowProblem({ ...base, checkOutStart: "08:00" }) ?? "", /after the start/);
  assert.match(timeTableWindowProblem({ ...base, checkOutEnd: "16:00" }) ?? "", /at or after the end/);
  assert.match(timeTableWindowProblem({ ...base, checkInStart: "08:00", checkInEnd: "07:00" }) ?? "", /before/);
});

test("punch windows work across midnight: a 22:00 to 06:00 night shift", () => {
  const night: ShiftDay = {
    ...NIGHT,
    breaks: [],
    timeTable: { ...NIGHT.timeTable, checkInStart: "21:00", checkInEnd: "23:00", checkOutStart: "05:00", checkOutEnd: "08:00" },
  };
  const r = rowOf(
    computeDay(input({ shifts: { prev: null, day: night, next: null }, punches: [punch(D, "21:45"), punch(addDays(D, 1), "06:10")] }))
  );
  assert.equal(r.status, "PRESENT");
  assert.equal(r.lateMinutes, 0);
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
