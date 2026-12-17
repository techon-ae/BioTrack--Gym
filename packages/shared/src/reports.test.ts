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
  reportDates,
  reportFilters,
  reportDefinition,
  reportToCsv,
  type ReportColumn,
} from "./reports.ts";

test("every category has reports, and old category addresses and quick links point at real ones", () => {
  for (const g of REPORT_GROUPS) assert.ok(REPORT_DEFINITIONS.some((d) => d.group === g.key), g.key);
  for (const d of REPORT_DEFINITIONS) assert.ok(REPORT_GROUPS.some((g) => g.key === d.group), d.kind);
  for (const target of Object.values(OLD_REPORT_GROUP)) assert.ok(REPORT_GROUPS.some((g) => g.key === target), target);
  for (const kind of MOST_USED_REPORTS) assert.ok(reportDefinition(kind), kind);
});

test("each report offers dates and filters, without repeats", () => {
  for (const d of REPORT_DEFINITIONS) {
    if (d.period === "month" || d.period === "now") assert.deepEqual(reportDates(d), [], d.kind);
    else assert.ok(reportDates(d).length > 0 && new Set(reportDates(d)).size === reportDates(d).length, d.kind);
    assert.equal(new Set(reportFilters(d)).size, reportFilters(d).length, d.kind);
  }
  assert.equal(reportDates(reportDefinition("transaction")!)[0], "today");
});

test("datesIn lists every date, across a month end", () => {
  assert.deepEqual(datesIn("2026-01-30", "2026-02-02"), ["2026-01-30", "2026-01-31", "2026-02-01", "2026-02-02"]);
  assert.deepEqual(datesIn("2026-03-05", "2026-03-05"), ["2026-03-05"]);
});

const text: ReportColumn = { key: "a", label: "A", type: "text" };

test("every report kind has one definition with unique column keys", () => {
  assert.equal(REPORT_DEFINITIONS.length, REPORT_KINDS.length);
  for (const kind of REPORT_KINDS) assert.ok(reportDefinition(kind), kind);
  for (const def of REPORT_DEFINITIONS) {
    const keys = columnsFor(def).map((c) => c.key);
    assert.equal(new Set(keys).size, keys.length, def.kind);
  }
});

test("monthRange covers the whole calendar month", () => {
  assert.deepEqual(monthRange("2026-11-17"), { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(monthRange("2028-02-05"), { from: "2028-02-01", to: "2028-02-29" });
});

test("minutes show as hours and minutes", () => {
  assert.equal(clockMinutes(450), "7:30");
  assert.equal(clockMinutes(5), "0:05");
  assert.equal(clockMinutes(0), "0:00");
});

test("cells show words, empty for no value", () => {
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
