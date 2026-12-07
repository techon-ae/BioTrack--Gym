import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MOST_USED_REPORTS,
  dayColumns,
  OLD_REPORT_GROUP,
  REPORT_GROUPS,
  REPORT_DEFINITIONS,
  REPORT_KINDS,
  cellText,
  columnsFor,
  clockMinutes,
  datesIn,
  monthRange,
  needsEmployee,
  payableDays,
  reportDates,
  reportDayStatus,
  reportFilters,
  reportDefinition,
  reportToCsv,
  workingDaysIn,
  type ReportColumn,
} from "./reports.ts";

test("every category has reports, and old category addresses and quick links point at real ones", () => {
  for (const g of REPORT_GROUPS) assert.ok(REPORT_DEFINITIONS.some((d) => d.group === g.key), g.key);
  for (const d of REPORT_DEFINITIONS) assert.ok(REPORT_GROUPS.some((g) => g.key === d.group), d.kind);
  for (const target of Object.values(OLD_REPORT_GROUP)) assert.ok(REPORT_GROUPS.some((g) => g.key === target), target);
  for (const kind of MOST_USED_REPORTS) assert.ok(reportDefinition(kind), kind);
});

test("each report offers only the dates and filters that fit it", () => {
  const def = (kind: string) => reportDefinition(kind)!;
  for (const d of REPORT_DEFINITIONS) {
    // A month report picks a month; a range report has at least one quick choice, without repeats.
    if (d.period === "month") assert.deepEqual(reportDates(d), [], d.kind);
    else assert.ok(reportDates(d).length > 0 && new Set(reportDates(d)).size === reportDates(d).length, d.kind);
    assert.ok(reportFilters(d).length > 0, d.kind);
  }
  assert.equal(reportDates(def("daily_time_card"))[0], "today");
  // Missing punch looks at finished days, so it never offers today.
  assert.equal(reportDates(def("missing_punch"))[0], "yesterday");
  assert.ok(!reportDates(def("missing_punch")).includes("today"));
  // Totals open on this month and do not offer single days.
  assert.equal(reportDates(def("summary_employee"))[0], "month");
  assert.ok(!reportDates(def("summary_employee")).includes("yesterday"));
  assert.equal(reportDates(def("weekly_overtime"))[0], "this_week");
  // A department total is narrowed by department only, a group total by group only.
  assert.deepEqual(reportFilters(def("summary_department")), ["department"]);
  assert.deepEqual(reportFilters(def("summary_group")), ["group"]);
  assert.deepEqual(reportFilters(def("daily_time_card")), ["search", "department", "group"]);
  // Employee history is about one person: it needs one picked, and offers no other "who" filter.
  assert.deepEqual(reportFilters(def("employee_history")), ["employee"]);
  assert.ok(needsEmployee(def("employee_history")));
  assert.ok(REPORT_DEFINITIONS.filter((d) => d.kind !== "employee_history").every((d) => !needsEmployee(d)));
  // It is one month at a time (the calendar), so it picks a month and has no quick date choices.
  assert.equal(def("employee_history").period, "month");
  assert.deepEqual(reportDates(def("employee_history")), []);
});

test("payable days: present, half a half day, paid leave, holidays and weekends", () => {
  assert.equal(payableDays({ present: 20, halfDays: 1, leave: 2, unpaidLeave: 0, holidays: 1, weekends: 8 }), 31.5);
  assert.equal(payableDays({ present: 17, halfDays: 0, leave: 2, unpaidLeave: 1, holidays: 1, weekends: 9 }), 28);
  assert.equal(payableDays({ present: 0, halfDays: 0, leave: 0, unpaidLeave: 0, holidays: 0, weekends: 0 }), 0);
  const def = reportDefinition("summary_payroll");
  assert.equal(def?.period, "month");
  assert.ok(def?.columns.some((c) => c.key === "payable"));
});

test("a running day shows as not in yet or at work; a finished day keeps its status", () => {
  assert.equal(reportDayStatus("ABSENT", true), "NOT_IN");
  // Absent so far, but already punched: they are at work, not missing.
  assert.equal(reportDayStatus("ABSENT", true, true), "AT_WORK");
  assert.equal(reportDayStatus("ABSENT", false, true), "ABSENT");
  assert.equal(reportDayStatus("INCOMPLETE", true), "AT_WORK");
  assert.equal(reportDayStatus("PRESENT", true), "PRESENT");
  assert.equal(reportDayStatus("ABSENT", false), "ABSENT");
  assert.equal(reportDayStatus("INCOMPLETE", false), "INCOMPLETE");
  assert.equal(cellText({ key: "s", label: "S", type: "status" }, "AT_WORK"), "At work");
});

test("datesIn lists every date, across a month end", () => {
  assert.deepEqual(datesIn("2026-01-30", "2026-02-02"), ["2026-01-30", "2026-01-31", "2026-02-01", "2026-02-02"]);
  assert.deepEqual(datesIn("2026-03-05", "2026-03-05"), ["2026-03-05"]);
});

test("pending leave counts working days only, cut to the report dates", () => {
  // Leave Fri 6 Nov to Tue 10 Nov 2026 (stored end = Wed 11, exclusive); weekend Sat 7 and Sun 8.
  const weekend = new Set(["2026-11-07", "2026-11-08"]);
  const working = (d: string) => !weekend.has(d);
  assert.equal(workingDaysIn("2026-11-06", "2026-11-11", "2026-11-01", "2026-11-30", working), 3);
  // Report dates cut the span on both sides.
  assert.equal(workingDaysIn("2026-11-06", "2026-11-11", "2026-11-09", "2026-11-09", working), 1);
  assert.equal(workingDaysIn("2026-11-06", "2026-11-11", "2026-11-07", "2026-11-08", working), 0);
  // A holiday inside the span is not a leave day either.
  assert.equal(workingDaysIn("2026-11-09", "2026-11-11", "2026-11-01", "2026-11-30", (d) => d !== "2026-11-10"), 1);
  // Leave entirely outside the dates.
  assert.equal(workingDaysIn("2026-12-01", "2026-12-03", "2026-11-01", "2026-11-30", () => true), 0);
});

const text: ReportColumn = { key: "a", label: "A", type: "text" };

test("every report kind has one definition with unique column keys", () => {
  assert.equal(REPORT_DEFINITIONS.length, REPORT_KINDS.length);
  for (const kind of REPORT_KINDS) assert.ok(reportDefinition(kind), kind);
  for (const def of REPORT_DEFINITIONS) {
    const keys = columnsFor(def, "2026-11-01", "2026-11-30").map((c) => c.key);
    assert.equal(new Set(keys).size, keys.length, def.kind);
  }
});

test("monthRange covers the whole calendar month", () => {
  assert.deepEqual(monthRange("2026-11-17"), { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(monthRange("2028-02-05"), { from: "2028-02-01", to: "2028-02-29" });
});

test("a grid report gets one column per day of the month", () => {
  const def = reportDefinition("monthly_status")!;
  const keys = columnsFor(def, "2026-02-01", "2026-02-28").map((c) => c.key);
  assert.ok(keys.includes("d1") && keys.includes("d28") && !keys.includes("d29"));
});

test("minutes show as hours and minutes", () => {
  assert.equal(clockMinutes(450), "7:30");
  assert.equal(clockMinutes(5), "0:05");
  assert.equal(clockMinutes(0), "0:00");
});

test("cells show words, empty for no value", () => {
  assert.equal(cellText({ key: "s", label: "S", type: "status" }, "HALF_DAY"), "Half day");
  assert.equal(cellText({ key: "m", label: "M", type: "minutes" }, 90), "1h 30m");
  assert.equal(cellText({ key: "m", label: "M", type: "minutes" }, 90, "clock"), "1:30");
  assert.equal(cellText(text, null), "");
});

test("csv quotes commas and quotes and neutralises formulas", () => {
  const csv = reportToCsv([text, { key: "n", label: "N, total", type: "number" }], [
    { a: 'He said "hi", ok', n: 3 },
    { a: "=SUM(A1)", n: -4 },
  ]);
  assert.equal(csv, 'A,"N, total"\r\n"He said ""hi"", ok",3\r\n\'=SUM(A1),-4\r\n');
});

test("day columns of a monthly grid carry the weekday", () => {
  const days = dayColumns("2026-11-01", "2026-11-03");
  assert.deepEqual(days.map((d) => [d.key, d.label]), [["d1", "1 Sun"], ["d2", "2 Mon"], ["d3", "3 Tue"]]);
});
