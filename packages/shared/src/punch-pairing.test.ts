import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDay, type AttendanceInput, type AttendanceOutcome, type AttendancePunch, type DayResult, type ShiftDay } from "./attendance.ts";
import { addDays, zonedTimeToUtc } from "./shifts.ts";
import { gapMs, mergeSpans, pairInstants, totalMs } from "./punch-pairing.ts";
import type { RuleSetSettings } from "./rules.ts";

const TZ = "Asia/Dubai";
const D = "2026-03-10";
const at = (time: string) => zonedTimeToUtc(D, time, TZ);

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
  punchPairing: "EVERY_PAIR",
  webPunch: "OFF",
  alertLateLimit: null,
  alertEarlyLeaveLimit: null,
  alertAbsenceLimit: null,
  alertFrequency: "NONE",
  alertWeekday: null,
  alertMonthDay: null,
};

const GENERAL: ShiftDay = {
  shiftId: "s",
  shiftName: "General",
  timeTable: { startTime: "09:00", endTime: "17:00", crossesMidnight: false },
  breaks: [{ startTime: "13:00", endTime: "14:00" }],
};

function day(times: string[], rules: Partial<RuleSetSettings> = {}): { result: DayResult; outcome: AttendanceOutcome } {
  const punches: AttendancePunch[] = times.map((t, k) => ({ id: k + 1, at: at(t), state: "UNKNOWN", source: "DEVICE_PULL", requestStatus: null }));
  const input: AttendanceInput = {
    workDate: D,
    timeZone: TZ,
    now: zonedTimeToUtc(addDays(D, 3), "12:00", TZ),
    employee: { joinDate: null, endDate: null },
    shifts: { prev: GENERAL, day: GENERAL, next: GENERAL },
    dayType: "WORKING",
    holidayName: null,
    ruleSetId: "r",
    ruleSetName: "Rules",
    rules: { ...RULES, ...rules },
    requests: [],
    punches,
  };
  const outcome = computeDay(input);
  assert.equal(outcome.kind, "ROW");
  return { result: (outcome as Extract<AttendanceOutcome, { kind: "ROW" }>).result, outcome };
}

test("spans: pairs in order, merges overlaps, measures gaps", () => {
  assert.deepEqual(pairInstants([1, 2, 5, 9, 11]), [[1, 2], [5, 9]]);
  assert.deepEqual(mergeSpans([[5, 9], [1, 2], [8, 10]]), [[1, 2], [5, 10]]);
  assert.equal(totalMs([[1, 2], [5, 9]]), 5);
  assert.equal(gapMs([[1, 2], [5, 9]], 0, 20), 3);
  assert.equal(gapMs([[1, 2], [5, 9]], 4, 20), 1);
  assert.equal(gapMs([[1, 9]], 0, 20), 0);
});

test("time out between pairs is not work", () => {
  const times = ["09:00", "10:00", "12:00", "17:00"];
  const paired = day(times).result;
  assert.equal(paired.workedMinutes, 6 * 60 - 60); // 1h + 5h, minus the break stayed in for
  assert.equal(paired.breakMinutes, 8 * 60 - paired.workedMinutes);
  assert.equal(day(times, { punchPairing: "FIRST_LAST" }).result.workedMinutes, 7 * 60);
});

test("punching out over the scheduled break does not deduct it twice", () => {
  const r = day(["09:00", "13:00", "14:00", "17:00"]).result;
  assert.equal(r.workedMinutes, 7 * 60);
  assert.equal(r.breakMinutes, 60);
  assert.equal(r.status, "PRESENT");
});

test("an odd number of punches is a missing check-out", () => {
  const r = day(["09:00", "13:00", "14:00"]).result;
  assert.equal(r.status, "INCOMPLETE");
  assert.equal(r.lastOutAt, null);
  assert.equal(r.workedMinutes, 4 * 60);
});

test("a repeat within a few minutes is ignored, so the order stays right", () => {
  const { result, outcome } = day(["09:00", "09:03", "17:00"]);
  assert.equal(result.workedMinutes, 7 * 60);
  assert.equal(outcome.punches[1].reason, "DUPLICATE");
});

test("automatic overtime skips the time spent out after the shift", () => {
  const r = day(["09:00", "18:00", "20:00", "21:00"], { overtimeMode: "AUTO" }).result;
  assert.equal(r.overtimeMinutes, 2 * 60);
});
