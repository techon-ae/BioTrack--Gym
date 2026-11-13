import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REPORT_DEFINITIONS,
  REPORT_KINDS,
  cellText,
  columnsFor,
  clockMinutes,
  monthRange,
  reportDefinition,
  reportToCsv,
  type ReportColumn,
} from "./reports.ts";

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
