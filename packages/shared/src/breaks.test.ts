import { test } from "node:test";
import assert from "node:assert/strict";
import { breakFitsTimeTable, breaksOverlap, findBreakProblems, type WorkingHours } from "./breaks.ts";

const DAY: WorkingHours = { startTime: "09:00", endTime: "18:00", crossesMidnight: false };
const LATE_DAY: WorkingHours = { startTime: "10:30", endTime: "19:00", crossesMidnight: false };
const NIGHT: WorkingHours = { startTime: "22:00", endTime: "06:00", crossesMidnight: true };

const b = (startTime: string, endTime: string, name = "B") => ({ name, startTime, endTime });

test("day table: break inside the hours fits", () => {
  assert.equal(breakFitsTimeTable(b("13:00", "14:00"), DAY), true);
});

test("day table: boundaries are inclusive", () => {
  assert.equal(breakFitsTimeTable(b("09:00", "09:30"), DAY), true); // exactly at the start
  assert.equal(breakFitsTimeTable(b("17:30", "18:00"), DAY), true); // exactly at the end
});

test("day table: the reported case, a 09:00-10:00 break on a table that starts at 10:30", () => {
  assert.equal(breakFitsTimeTable(b("09:00", "10:00"), LATE_DAY), false);
});

test("day table: partly outside is rejected on either side", () => {
  assert.equal(breakFitsTimeTable(b("08:30", "09:30"), DAY), false); // starts before
  assert.equal(breakFitsTimeTable(b("17:30", "18:30"), DAY), false); // ends after
  assert.equal(breakFitsTimeTable(b("19:00", "20:00"), DAY), false); // wholly after
});

test("night table: evening piece fits", () => {
  assert.equal(breakFitsTimeTable(b("22:00", "22:30"), NIGHT), true); // exactly at the start
  assert.equal(breakFitsTimeTable(b("23:00", "23:59"), NIGHT), true);
});

test("night table: morning piece fits", () => {
  assert.equal(breakFitsTimeTable(b("02:00", "02:30"), NIGHT), true); // the tea break
  assert.equal(breakFitsTimeTable(b("00:00", "00:30"), NIGHT), true);
  assert.equal(breakFitsTimeTable(b("05:30", "06:00"), NIGHT), true); // exactly at the end
});

test("night table: daytime breaks and partial overlaps are rejected", () => {
  assert.equal(breakFitsTimeTable(b("12:00", "12:30"), NIGHT), false); // mid-day
  assert.equal(breakFitsTimeTable(b("21:00", "23:00"), NIGHT), false); // starts before 22:00
  assert.equal(breakFitsTimeTable(b("05:30", "06:30"), NIGHT), false); // ends after 06:00
  assert.equal(breakFitsTimeTable(b("07:00", "08:00"), NIGHT), false);
});

test("breaksOverlap: day table", () => {
  assert.equal(breaksOverlap(b("10:00", "10:30"), b("10:15", "10:45"), DAY), true);
  assert.equal(breaksOverlap(b("10:00", "10:30"), b("10:30", "11:00"), DAY), false); // touching
  assert.equal(breaksOverlap(b("10:00", "10:30"), b("13:00", "14:00"), DAY), false);
});

test("breaksOverlap: night table keeps evening before morning", () => {
  assert.equal(breaksOverlap(b("23:00", "23:30"), b("01:00", "01:30"), NIGHT), false);
  assert.equal(breaksOverlap(b("01:00", "01:45"), b("01:30", "02:00"), NIGHT), true);
  assert.equal(breaksOverlap(b("23:00", "23:45"), b("23:30", "23:59"), NIGHT), true);
});

test("findBreakProblems: clean set returns nothing", () => {
  assert.deepEqual(findBreakProblems(DAY, [b("10:00", "10:15", "Tea"), b("13:00", "14:00", "Lunch")]), []);
});

test("findBreakProblems: reports misfit and overlap with names and times", () => {
  const problems = findBreakProblems(LATE_DAY, [
    b("09:00", "10:00", "Early tea"),
    b("12:00", "13:00", "Lunch"),
    b("12:30", "13:30", "Late lunch"),
  ]);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /"Early tea" \(09:00-10:00\) is outside the working hours 10:30-19:00/);
  assert.match(problems[1], /"Lunch" \(12:00-13:00\) and "Late lunch" \(12:30-13:30\) overlap/);
});
