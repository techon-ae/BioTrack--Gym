import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MOST_USED_REPORTS,
  OLD_REPORT_GROUP,
  REPORT_GROUPS,
  REPORT_DEFINITIONS,
  REPORT_KINDS,
  cellText,
  columnsFor,
  clockMinutes,
  datesIn,
  monthRange,
  payableDays,
  reportDayStatus,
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
  // A month report always reads its whole month, so a day default would be ignored.
  for (const d of REPORT_DEFINITIONS) if (d.defaultRange) assert.equal(d.period, "range", d.kind);
  // Missing punch looks at finished days, so it opens on yesterday.
  assert.equal(reportDefinition("missing_punch")?.defaultRange, "yesterday");
});

test("payable days: present, half a half day, leave, holidays and weekends", () => {
  assert.equal(payableDays({ present: 20, halfDays: 1, leave: 2, holidays: 1, weekends: 8 }), 31.5);
  assert.equal(payableDays({ present: 0, halfDays: 0, leave: 0, holidays: 0, weekends: 0 }), 0);
  const def = reportDefinition("summary_payroll");
  assert.equal(def?.period, "month");
  assert.ok(def?.columns.some((c) => c.key === "payable"));
});

test("a running day shows as not in yet or at work; a finished day keeps its status", () => {
  assert.equal(reportDayStatus("ABSENT", true), "NOT_IN");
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
