import { test } from "node:test";
import assert from "node:assert/strict";
import {
  resolveRuleSet,
  dayTypeFor,
  validateRuleSettings,
  validateHoliday,
  stepRuleSentence,
  type ResolvableRuleSet,
  type RuleSetSettings,
  holidaysFor,
} from "./rules.ts";

const rs = (over: Partial<ResolvableRuleSet> & { id: string }): ResolvableRuleSet => ({
  scope: "GLOBAL",
  isActive: true,
  employeeGroupId: null,
  departmentIds: [],
  employeeIds: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  ...over,
});

const GLOBAL = rs({ id: "global" });
const FACTORY = rs({ id: "factory", scope: "DEPARTMENT", departmentIds: ["warehouse", "production"] });
const DRIVERS = rs({ id: "drivers", scope: "GROUP", employeeGroupId: "g-drivers", createdAt: "2026-02-01T00:00:00.000Z" });
const NIGHT = rs({ id: "night", scope: "GROUP", employeeGroupId: "g-night", createdAt: "2026-03-01T00:00:00.000Z" });
const ALL = [GLOBAL, FACTORY, DRIVERS, NIGHT];

test("resolveRuleSet: global when nothing more specific matches", () => {
  assert.equal(resolveRuleSet(ALL, { employeeId: "e1", departmentId: "sales", groupIds: [] })?.id, "global");
  assert.equal(resolveRuleSet(ALL, { employeeId: "e1", departmentId: null, groupIds: [] })?.id, "global");
});

test("resolveRuleSet: department beats global, group beats department", () => {
  assert.equal(resolveRuleSet(ALL, { employeeId: "e1", departmentId: "warehouse", groupIds: [] })?.id, "factory");
  assert.equal(resolveRuleSet(ALL, { employeeId: "e1", departmentId: "warehouse", groupIds: ["g-drivers"] })?.id, "drivers");
});

test("resolveRuleSet: two group rule sets, the oldest wins regardless of order", () => {
  const ctx = { employeeId: "e1", departmentId: null, groupIds: ["g-night", "g-drivers"] };
  assert.equal(resolveRuleSet(ALL, ctx)?.id, "drivers");
  assert.equal(resolveRuleSet([...ALL].reverse(), ctx)?.id, "drivers");
});

test("resolveRuleSet: a switched-off rule set falls back one level", () => {
  const off = [GLOBAL, { ...FACTORY, isActive: false }, { ...DRIVERS, isActive: false }];
  assert.equal(resolveRuleSet(off, { employeeId: "e1", departmentId: "warehouse", groupIds: ["g-drivers"] })?.id, "global");
});

test("resolveRuleSet: personal beats group, department and global", () => {
  const ANNA = rs({ id: "anna", scope: "EMPLOYEE", employeeIds: ["e-anna", "e-ben"] });
  const withPersonal = [...ALL, ANNA];
  const ctx = { employeeId: "e-anna", departmentId: "warehouse", groupIds: ["g-drivers"] };
  assert.equal(resolveRuleSet(withPersonal, ctx)?.id, "anna");
  assert.equal(resolveRuleSet(withPersonal, { ...ctx, employeeId: "e-other" })?.id, "drivers");
  const off = [...ALL, { ...ANNA, isActive: false }];
  assert.equal(resolveRuleSet(off, ctx)?.id, "drivers");
});

test("dayTypeFor: weekend, holiday, working, and an empty weekend list", () => {
  const holidays = [{ name: "Eid", startDate: "2026-03-20", endDate: "2026-03-23" }];
  // 2026-03-21 is a Saturday inside the holiday: holiday wins.
  assert.deepEqual(dayTypeFor([0, 6], holidays, "2026-03-21"), { dayType: "HOLIDAY", holidayName: "Eid" });
  assert.deepEqual(dayTypeFor([0, 6], holidays, "2026-03-28"), { dayType: "WEEKEND", holidayName: null });
  assert.deepEqual(dayTypeFor([0, 6], holidays, "2026-03-25"), { dayType: "WORKING", holidayName: null });
  assert.equal(dayTypeFor([], [], "2026-03-28").dayType, "WORKING");
});

const VALID: RuleSetSettings = {
  weekendDays: [5, 6],
  weekendColor: "#cbd5e1",
  overtimeMode: "APPROVAL",
  compensateEnabled: false,
  workdayOtEnabled: true,
  workdayOtMinMinutes: null,
  workdayOtMaxMinutes: 120,
  weekendOtEnabled: true,
  weekendOtMinMinutes: 60,
  weekendOtMaxMinutes: 480,
  holidayOtEnabled: false,
  holidayOtMinMinutes: null,
  holidayOtMaxMinutes: null,
  weeklyOtEnabled: false,
  weeklyOtMinMinutes: null,
  weeklyOtMaxMinutes: null,
  otRoundUnit: null,
  otRoundMode: "DOWN",
  otLevels: {},
  lateHalfDayFromMin: 30,
  lateFullDayFromMin: 120,
  earlyHalfDayFromMin: 60,
  earlyFullDayFromMin: null,
  lateGraceMinutes: 0,
  earlyGraceMinutes: 0,
  missingCheckoutResult: "INCOMPLETE",
  punchPairing: "FIRST_LAST",
  webPunch: "OFF",
  alertLateLimit: 3,
  alertEarlyLeaveLimit: null,
  alertAbsenceLimit: null,
  alertFrequency: "WEEKLY",
  alertWeekday: 0,
  alertMonthDay: null,
};

test("validateRuleSettings: valid settings pass", () => {
  assert.deepEqual(validateRuleSettings(VALID), []);
});

test("validateRuleSettings: each safety rule is refused", () => {
  const bad = (over: Partial<RuleSetSettings>) => validateRuleSettings({ ...VALID, ...over });
  assert.equal(bad({ lateHalfDayFromMin: 120, lateFullDayFromMin: 120 }).length, 1);
  assert.equal(bad({ earlyHalfDayFromMin: 200, earlyFullDayFromMin: 100 }).length, 1);
  assert.equal(bad({ weekendOtMinMinutes: 500 }).length, 1);
  assert.equal(bad({ alertFrequency: "WEEKLY", alertWeekday: null }).length, 1);
  assert.equal(bad({ alertFrequency: "MONTHLY", alertMonthDay: null }).length, 1);
  assert.equal(bad({ alertMonthDay: 32 }).length, 1);
  assert.equal(bad({ weekendDays: [7] }).length, 1);
  assert.equal(bad({ lateHalfDayFromMin: -5 }).length, 1);
  assert.equal(bad({ lateGraceMinutes: -1 }).length, 1);
  assert.equal(bad({ earlyGraceMinutes: 1.5 }).length, 1);
});

test("validateHoliday: end before start and empty name are refused", () => {
  assert.deepEqual(validateHoliday({ name: "Eid", startDate: "2026-03-20", endDate: "2026-03-20" }), []);
  assert.equal(validateHoliday({ name: "Eid", startDate: "2026-03-20", endDate: "2026-03-19" }).length, 1);
  assert.equal(validateHoliday({ name: " ", startDate: "2026-03-20", endDate: "2026-03-20" }).length, 1);
});

test("stepRuleSentence: describes every combination", () => {
  assert.equal(stepRuleSentence(30, 120), "30 to 119 minutes: half day. 120 or more: full day.");
  assert.equal(stepRuleSentence(60, null), "60 minutes or more: half day. Never a full day.");
  assert.equal(stepRuleSentence(null, 90), "90 minutes or more: full day. Never a half day.");
  assert.match(stepRuleSentence(null, null), /No rule/);
  assert.match(stepRuleSentence(150, 120), /must be lower/);
});

test("a holiday reaches everyone, or only the departments, groups or people it names", () => {
  const person = { employeeId: "e1", departmentId: "d1", groupIds: ["g1", "g2"] };
  const of = (appliesTo: "ALL" | "DEPARTMENTS" | "GROUPS" | "EMPLOYEES", targetIds: string[]) =>
    holidaysFor([{ appliesTo, targetIds }], person).length;
  assert.equal(of("ALL", []), 1);
  assert.equal(of("DEPARTMENTS", ["d1"]), 1);
  assert.equal(of("DEPARTMENTS", ["d2"]), 0);
  assert.equal(of("GROUPS", ["g2"]), 1);
  assert.equal(of("GROUPS", ["g9"]), 0);
  assert.equal(of("EMPLOYEES", ["e1"]), 1);
  assert.equal(of("EMPLOYEES", ["e2"]), 0);
  // A holiday whose last department or group was removed reaches nobody.
  assert.equal(of("GROUPS", []), 0);
});

