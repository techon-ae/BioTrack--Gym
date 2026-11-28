import { test } from "node:test";
import assert from "node:assert/strict";
import {
  weekOfMonth,
  weekdayOf,
  addDays,
  shiftAppliesOn,
  shiftsCollide,
  dateRangesOverlap,
  resolveAssignment,
  findCompetingAssignments,
  zonedTimeToUtc,
  shiftWindow,
  findShiftOccurrence,
  hoursOn,
  anchorShift,
  type ShiftWithHours,
  type AssignmentRule,
  type ShiftRule,
  type TimeTableRule,
} from "./shifts.ts";

const DUBAI = "Asia/Dubai";
const NIGHT: TimeTableRule = { startTime: "22:00", endTime: "06:00", crossesMidnight: true };
const DAY: TimeTableRule = { startTime: "09:00", endTime: "18:00", crossesMidnight: false };

test("weekOfMonth: December 2026 starts on a Tuesday", () => {
  assert.equal(weekdayOf("2026-12-01"), 2);
  assert.equal(weekOfMonth("2026-12-01"), 1);
  assert.equal(weekOfMonth("2026-12-05"), 1); // partial first week ends Saturday
  assert.equal(weekOfMonth("2026-12-06"), 2); // Sunday starts week 2
  assert.equal(weekOfMonth("2026-12-13"), 3);
  assert.equal(weekOfMonth("2026-12-20"), 4);
  assert.equal(weekOfMonth("2026-12-27"), 5);
  assert.equal(weekOfMonth("2026-12-31"), 5);
});

test("weekOfMonth: a sixth calendar row is folded into week 5", () => {
  assert.equal(weekOfMonth("2026-08-01"), 1); // Saturday, alone in week 1
  assert.equal(weekOfMonth("2026-08-23"), 5);
  assert.equal(weekOfMonth("2026-08-30"), 5); // would be week 6
  assert.equal(weekOfMonth("2026-08-31"), 5);
});

test("weekOfMonth: February in a common and a leap year", () => {
  assert.equal(weekOfMonth("2026-02-28"), 4); // 28 days starting on Sunday = exactly 4 weeks
  assert.equal(weekOfMonth("2027-02-28"), 5); // starts Monday, last Sunday is alone in week 5
  assert.equal(weekOfMonth("2028-02-29"), 5); // leap day
});

test("weekOfMonth: Monday week start changes the boundaries", () => {
  assert.equal(weekOfMonth("2026-12-06", 1), 1); // Sunday still belongs to week 1
  assert.equal(weekOfMonth("2026-12-07", 1), 2); // Monday starts week 2
});

test("addDays crosses month and year ends", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
});

test("shiftAppliesOn: weekly covers every day of its weeks, daily covers its weekdays", () => {
  const night: ShiftRule = { periodType: "WEEKLY", weeks: [1, 3, 5], weekdays: [] };
  const office: ShiftRule = { periodType: "DAILY", weeks: [], weekdays: [1, 2, 3, 4, 5] };
  assert.equal(shiftAppliesOn(night, "2026-12-31"), true); // week 5
  assert.equal(shiftAppliesOn(night, "2026-12-08"), false); // week 2
  assert.equal(shiftAppliesOn(office, "2026-12-07"), true); // Monday
  assert.equal(shiftAppliesOn(office, "2026-12-06"), false); // Sunday
});

test("shiftsCollide / dateRangesOverlap", () => {
  const w13: ShiftRule = { periodType: "WEEKLY", weeks: [1, 3], weekdays: [] };
  const w24: ShiftRule = { periodType: "WEEKLY", weeks: [2, 4], weekdays: [] };
  const w3: ShiftRule = { periodType: "WEEKLY", weeks: [3], weekdays: [] };
  const mon: ShiftRule = { periodType: "DAILY", weeks: [], weekdays: [1] };
  const tue: ShiftRule = { periodType: "DAILY", weeks: [], weekdays: [2] };
  assert.equal(shiftsCollide(w13, w24), false);
  assert.equal(shiftsCollide(w13, w3), true);
  assert.equal(shiftsCollide(mon, tue), false);
  assert.equal(shiftsCollide(w13, mon), true);

  assert.equal(dateRangesOverlap("2026-01-01", "2026-01-31", "2026-02-01", null), false);
  assert.equal(dateRangesOverlap("2026-01-01", null, "2026-02-01", null), true);
  assert.equal(dateRangesOverlap("2026-01-01", "2026-02-01", "2026-02-01", "2026-03-01"), true);
});

const A = (over: Partial<AssignmentRule> & Pick<AssignmentRule, "id" | "targetType" | "targetId">): AssignmentRule => ({
  shiftId: "s",
  startDate: "2026-01-01",
  endDate: null,
  ...over,
});

test("resolveAssignment: employee beats group beats department", () => {
  const ctx = { employeeId: "e1", departmentId: "d1", groupIds: ["g1"] };
  const list = [
    A({ id: "a1", targetType: "DEPARTMENT", targetId: "d1", shiftId: "dept" }),
    A({ id: "a2", targetType: "GROUP", targetId: "g1", shiftId: "group" }),
  ];
  assert.equal(resolveAssignment(list, ctx, "2026-12-10")?.shiftId, "group");
  list.push(A({ id: "a3", targetType: "EMPLOYEE", targetId: "e1", shiftId: "emp" }));
  assert.equal(resolveAssignment(list, ctx, "2026-12-10")?.shiftId, "emp");
});

test("resolveAssignment: a temporary shift wins on its dates, then the usual one returns", () => {
  const ctx = { employeeId: "e1", departmentId: "d1", groupIds: [] };
  const usual = A({ id: "a1", targetType: "EMPLOYEE", targetId: "e1", shiftId: "usual" });
  const own = A({ id: "a2", targetType: "EMPLOYEE", targetId: "e1", shiftId: "swap", startDate: "2026-12-10", endDate: "2026-12-11", temporary: true });
  const on = (date: string) => resolveAssignment([usual, own], ctx, date)?.shiftId;
  assert.equal(on("2026-12-09"), "usual");
  assert.equal(on("2026-12-10"), "swap");
  assert.equal(on("2026-12-11"), "swap");
  assert.equal(on("2026-12-12"), "usual");
  // Temporary for the whole department still beats someone's own usual shift; their own temporary beats that.
  const dept = A({ id: "a3", targetType: "DEPARTMENT", targetId: "d1", shiftId: "ramadan", startDate: "2026-12-01", endDate: "2026-12-31", temporary: true });
  assert.equal(resolveAssignment([usual, dept], ctx, "2026-12-09")?.shiftId, "ramadan");
  assert.equal(resolveAssignment([usual, dept, own], ctx, "2026-12-10")?.shiftId, "swap");
  // A day the temporary shift does not apply on keeps the usual one.
  assert.equal(resolveAssignment([usual, own], ctx, "2026-12-10", (a) => a.id !== "a2")?.shiftId, "usual");
  // A temporary and a usual assignment never count as competing.
  assert.deepEqual(findCompetingAssignments([usual, own], ctx, "2026-12-10", own), []);
});

test("resolveAssignment: respects dates, other employees and weekly applicability", () => {
  const ctx = { employeeId: "e1", departmentId: "d1", groupIds: [] };
  const shifts: Record<string, ShiftRule> = {
    day: { periodType: "WEEKLY", weeks: [2, 4], weekdays: [] },
    night: { periodType: "WEEKLY", weeks: [1, 3, 5], weekdays: [] },
  };
  const list = [
    A({ id: "a1", targetType: "DEPARTMENT", targetId: "d1", shiftId: "day" }),
    A({ id: "a2", targetType: "DEPARTMENT", targetId: "d1", shiftId: "night" }),
    A({ id: "a3", targetType: "EMPLOYEE", targetId: "someone-else", shiftId: "night" }),
    A({ id: "a4", targetType: "DEPARTMENT", targetId: "d1", shiftId: "future", startDate: "2027-06-01" }),
  ];
  const applies = (a: AssignmentRule, date: string) =>
    !shifts[a.shiftId] || shiftAppliesOn(shifts[a.shiftId], date);
  assert.equal(resolveAssignment(list, ctx, "2026-12-31", applies)?.shiftId, "night"); // week 5
  assert.equal(resolveAssignment(list, ctx, "2026-12-08", applies)?.shiftId, "day"); // week 2
  assert.equal(resolveAssignment([], ctx, "2026-12-08"), null);
  // a shift that does not apply on the date must not shadow a department shift that does
  const emp = A({ id: "a5", targetType: "EMPLOYEE", targetId: "e1", shiftId: "night" });
  assert.equal(resolveAssignment([...list, emp], ctx, "2026-12-08", applies)?.shiftId, "day");
});

test("zonedTimeToUtc: Dubai has no daylight saving (UTC+4)", () => {
  assert.equal(zonedTimeToUtc("2026-12-31", "22:00", DUBAI).toISOString(), "2026-12-31T18:00:00.000Z");
});

test("shiftWindow: a night shift ends on the next day", () => {
  const w = shiftWindow("2026-12-31", NIGHT, DUBAI);
  assert.equal(w.start.toISOString(), "2026-12-31T18:00:00.000Z");
  assert.equal(w.end.toISOString(), "2027-01-01T02:00:00.000Z");
});

test("shiftWindow: daylight saving makes a night shift 7 hours (spring) or 9 hours (autumn)", () => {
  const NY = "America/New_York";
  const spring = shiftWindow("2026-03-07", NIGHT, NY); // clocks jump 02:00 -> 03:00 on Mar 8
  assert.equal((spring.end.getTime() - spring.start.getTime()) / 3_600_000, 7);
  const autumn = shiftWindow("2026-10-31", NIGHT, NY); // clocks fall back on Nov 1
  assert.equal((autumn.end.getTime() - autumn.start.getTime()) / 3_600_000, 9);
});

// Production Night = weekly, weeks 1, 3, 5, night time table. Others have no shift.
const nightShift: ShiftRule = { periodType: "WEEKLY", weeks: [1, 3, 5], weekdays: [] };
const lookupNight = (date: string) =>
  shiftAppliesOn(nightShift, date) ? { timeTable: NIGHT, shiftName: "Production Night" } : null;

test("findShiftOccurrence: check-in and check-out of a year-end night shift both belong to Dec 31", () => {
  const checkIn = new Date("2026-12-31T17:50:00Z"); // 21:50 Dubai
  const checkOut = new Date("2027-01-01T02:05:00Z"); // 06:05 Jan 1 Dubai
  assert.equal(findShiftOccurrence(checkIn, DUBAI, lookupNight)?.window.shiftDate, "2026-12-31");
  assert.equal(findShiftOccurrence(checkOut, DUBAI, lookupNight)?.window.shiftDate, "2026-12-31");
});

test("findShiftOccurrence: a punch far from any shift matches nothing", () => {
  const noon = new Date("2026-12-31T08:00:00Z"); // 12:00 Dubai
  assert.equal(findShiftOccurrence(noon, DUBAI, lookupNight), null);
});

test("findShiftOccurrence: a day off the previous evening does not capture a morning punch", () => {
  // Week 2 (Dec 6-12) has no night shift, so a 06:05 punch on Dec 7 matches nothing.
  const punch = new Date("2026-12-07T02:05:00Z");
  assert.equal(findShiftOccurrence(punch, DUBAI, lookupNight), null);
});

test("findShiftOccurrence: day shift punches stay on their own date", () => {
  const lookupDay = () => ({ timeTable: DAY });
  const punch = new Date("2026-12-10T05:05:00Z"); // 09:05 Dubai
  assert.equal(findShiftOccurrence(punch, DUBAI, lookupDay)?.window.shiftDate, "2026-12-10");
});

test("findCompetingAssignments: two groups with different shifts are reported", () => {
  const ctx = { employeeId: "e1", departmentId: "d1", groupIds: ["g1", "g2"] };
  const gx = A({ id: "a1", targetType: "GROUP", targetId: "g1", shiftId: "gx", startDate: "2027-05-01" });
  const gy = A({ id: "a2", targetType: "GROUP", targetId: "g2", shiftId: "gy", startDate: "2027-05-10" });
  const winner = resolveAssignment([gx, gy], ctx, "2027-05-17");
  assert.equal(winner?.id, "a2"); // the one that started latest wins
  const rest = findCompetingAssignments([gx, gy], ctx, "2027-05-17", winner!);
  assert.deepEqual(rest.map((a) => a.id), ["a1"]);
});

test("findCompetingAssignments: ignores other levels, the same shift, inactive dates and shifts that do not apply", () => {
  const ctx = { employeeId: "e1", departmentId: "d1", groupIds: ["g1", "g2"] };
  const win = A({ id: "w", targetType: "GROUP", targetId: "g1", shiftId: "s1", startDate: "2027-05-10" });
  const dept = A({ id: "d", targetType: "DEPARTMENT", targetId: "d1", shiftId: "s2" });
  const sameShift = A({ id: "same", targetType: "GROUP", targetId: "g2", shiftId: "s1" });
  const ended = A({ id: "old", targetType: "GROUP", targetId: "g2", shiftId: "s3", endDate: "2027-04-30" });
  const notApplying = A({ id: "na", targetType: "GROUP", targetId: "g2", shiftId: "s4" });
  const list = [win, dept, sameShift, ended, notApplying];
  const rest = findCompetingAssignments(list, ctx, "2027-05-17", win, (a) => a.shiftId !== "s4");
  assert.deepEqual(rest, []);
});

test("hoursOn: a weekday with its own time table works those hours, the others the shift's own", () => {
  const shift: ShiftWithHours = {
    periodType: "DAILY",
    timeTableId: "general",
    startTime: "09:00",
    endTime: "18:00",
    crossesMidnight: false,
    dayHours: { 5: { timeTableId: "half", startTime: "09:00", endTime: "13:00", crossesMidnight: false } }, // Friday
  };
  assert.equal(weekdayOf("2026-12-04"), 5);
  assert.equal(hoursOn(shift, "2026-12-04").endTime, "13:00");
  assert.equal(hoursOn(shift, "2026-12-04").timeTableId, "half");
  assert.equal(hoursOn(shift, "2026-12-03").endTime, "18:00"); // Thursday
  // weekly shifts have no weekday hours
  assert.equal(hoursOn({ ...shift, periodType: "WEEKLY" }, "2026-12-04").endTime, "18:00");
});

test("cycle: a 5-day round with 3 working days", () => {
  const rule: ShiftRule = { periodType: "CYCLE", weeks: [], weekdays: [], cycle: { unit: "DAY", length: 5, start: "2026-11-16", slots: [1, 2, 3] } };
  assert.equal(shiftAppliesOn(rule, "2026-11-16"), true);
  assert.equal(shiftAppliesOn(rule, "2026-11-18"), true);
  assert.equal(shiftAppliesOn(rule, "2026-11-19"), false);
  assert.equal(shiftAppliesOn(rule, "2026-11-20"), false);
  assert.equal(shiftAppliesOn(rule, "2026-11-21"), true); // the next round starts
  assert.equal(shiftAppliesOn(rule, "2026-11-14"), false); // before the start the round counts backwards
});

test("cycle: two-week rotation lines up on Mondays", () => {
  // Start on a Wednesday: slots still begin on that week's Monday.
  const rule: ShiftRule = { periodType: "CYCLE", weeks: [], weekdays: [], cycle: { unit: "WEEK", length: 2, start: "2026-11-18", slots: [1, 2, 3, 4, 5] } };
  assert.equal(shiftAppliesOn(rule, "2026-11-16"), true); // Monday, week 1
  assert.equal(shiftAppliesOn(rule, "2026-11-21"), false); // Saturday, week 1
  assert.equal(shiftAppliesOn(rule, "2026-11-23"), false); // Monday, week 2 (slot 8)
  assert.equal(shiftAppliesOn(rule, "2026-11-30"), true); // Monday, week 3 = week 1 again
});

test("cycle: month by day of the month, and its hours", () => {
  const shift: ShiftWithHours = {
    periodType: "CYCLE",
    timeTableId: "a",
    startTime: "09:00",
    endTime: "18:00",
    crossesMidnight: false,
    cycle: { unit: "MONTH", length: 1, start: "2026-01-01", slots: [1, 15] },
    cycleHours: { 15: { timeTableId: "b", startTime: "10:00", endTime: "19:00", crossesMidnight: false } },
  };
  assert.equal(shiftAppliesOn(shift as unknown as ShiftRule, "2026-03-15"), true);
  assert.equal(shiftAppliesOn(shift as unknown as ShiftRule, "2026-03-16"), false);
  assert.equal(hoursOn(shift, "2026-03-15").startTime, "10:00");
  assert.equal(hoursOn(shift, "2026-03-01").startTime, "09:00");
});

test("cycle: anchorShift counts the round from the assignment start", () => {
  const shift: ShiftRule = { periodType: "CYCLE", weeks: [], weekdays: [], cycle: { unit: "DAY", length: 5, start: "2000-01-01", slots: [1, 2, 3] } };
  const a = anchorShift(shift, "2026-11-16");
  const b = anchorShift(shift, "2026-11-18"); // a second team starting two days later
  assert.equal(shiftAppliesOn(a, "2026-11-16"), true);
  assert.equal(shiftAppliesOn(a, "2026-11-19"), false);
  assert.equal(shiftAppliesOn(b, "2026-11-19"), true);
  assert.equal(shiftAppliesOn(b, "2026-11-16"), false);
  // Other shift types pass through untouched.
  const daily: ShiftRule = { periodType: "DAILY", weeks: [], weekdays: [1] };
  assert.equal(anchorShift(daily, "2026-11-16"), daily);
});
