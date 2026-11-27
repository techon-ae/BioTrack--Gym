import { test } from "node:test";
import assert from "node:assert/strict";
import { isScheduleDue, isSendDay, scheduleFileName, schedulePeriod, type ScheduleTiming } from "./report-schedules.ts";

const timing = (over: Partial<ScheduleTiming>): ScheduleTiming => ({
  frequency: "DAILY",
  weekday: null,
  monthDay: null,
  sendTime: "08:00",
  ...over,
});

test("a schedule is due once the time passes, and once a day", () => {
  const daily = timing({});
  assert.equal(isScheduleDue(daily, "2026-11-27", "07:59", null), false);
  assert.equal(isScheduleDue(daily, "2026-11-27", "08:00", null), true);
  assert.equal(isScheduleDue(daily, "2026-11-27", "23:00", "2026-11-26"), true);
  assert.equal(isScheduleDue(daily, "2026-11-27", "09:00", "2026-11-27"), false);
});

test("weekly and monthly send days", () => {
  // 27 November 2026 is a Friday.
  assert.equal(isSendDay(timing({ frequency: "WEEKLY", weekday: 5 }), "2026-11-27"), true);
  assert.equal(isSendDay(timing({ frequency: "WEEKLY", weekday: 1 }), "2026-11-27"), false);
  assert.equal(isSendDay(timing({ frequency: "MONTHLY", monthDay: 31 }), "2026-11-30"), true);
  assert.equal(isSendDay(timing({ frequency: "MONTHLY", monthDay: 31 }), "2026-12-30"), false);
  assert.equal(isSendDay(timing({ frequency: "MONTHLY", monthDay: 29 }), "2027-02-28"), true);
});

test("the dates a report covers", () => {
  assert.deepEqual(schedulePeriod("TODAY", "2026-01-01"), { from: "2026-01-01", to: "2026-01-01" });
  assert.deepEqual(schedulePeriod("YESTERDAY", "2026-01-01"), { from: "2025-12-31", to: "2025-12-31" });
  assert.deepEqual(schedulePeriod("LAST_7_DAYS", "2026-11-27"), { from: "2026-11-20", to: "2026-11-26" });
  assert.deepEqual(schedulePeriod("MONTH_TO_DATE", "2026-11-27"), { from: "2026-11-01", to: "2026-11-27" });
  assert.deepEqual(schedulePeriod("LAST_MONTH", "2026-03-15"), { from: "2026-02-01", to: "2026-02-28" });
});

test("file names are safe on any server", () => {
  assert.equal(scheduleFileName("Daily late / early", "2026-11-26", "2026-11-26", "pdf"), "Daily-late-early_2026-11-26.pdf");
  assert.equal(scheduleFileName("../..", "2026-11-01", "2026-11-30", "csv"), "report_2026-11-01_to_2026-11-30.csv");
});
