import { test } from "node:test";
import assert from "node:assert/strict";
import { payrollReport, payrollReportRangeProblem, type PayrollReportLine } from "./payroll-reports.ts";

const line: PayrollReportLine = {
  month: "2026-10",
  code: "E1",
  name: "John Doe",
  departmentName: "IT",
  branchName: "Dubai",
  basic: "3100.000",
  additions: "1345.500",
  deductions: "433.330",
  net: "4012.170",
  details: {
    calendarDays: 31,
    employedDays: 31,
    paidDays: 31,
    monthlySalary: "3100.00",
    salaries: [],
    lines: [
      { formulaId: "f1", name: "Overtime", kind: "OVERTIME", effect: "ADD", leaveType: null, expression: "x", amount: "120.00", error: null },
      { formulaId: "f2", name: "Absence", kind: "EXCEPTION", effect: "SUBTRACT", leaveType: null, expression: "y", amount: "50.00", error: null },
    ],
    extras: [
      { source: "EXTRA", refId: "e", name: "Bonus", effect: "ADD", amount: "500.00" },
      { source: "LOAN_INSTALMENT", refId: "l", name: "Car loan: instalment 1 of 3", effect: "SUBTRACT", amount: "333.33" },
    ],
    figures: { payable_days: 30, absent_days: 1, worked_hours: 200.5 },
  },
};

test("increases and deductions list formulas then one-off lines", () => {
  assert.deepEqual(payrollReport("increases", [line]).rows.map((r) => [r.item, r.source, r.amount]), [
    ["Overtime", "Overtime formula", 120],
    ["Bonus", "Extra", 500],
  ]);
  assert.deepEqual(payrollReport("deductions", [line]).rows.map((r) => [r.item, r.amount]), [
    ["Absence", 50],
    ["Car loan: instalment 1 of 3", 333.33],
  ]);
});

test("structure, details and attendance read the saved copy", () => {
  assert.equal(payrollReport("structure", [line]).rows[0].formulas, "Overtime, Absence");
  assert.equal(payrollReport("details", [line]).rows[0].net, 4012.17);
  const att = payrollReport("attendance", [line]).rows[0];
  assert.equal(att.payable_days, 30);
  assert.equal(att.worked_hours, 200.5);
  assert.equal(att.late_hours, null);
});

test("older run lines without extras still work", () => {
  const old = { ...line, details: { ...line.details, extras: undefined as never } };
  assert.equal(payrollReport("increases", [old]).rows.length, 1);
});

test("month range checks", () => {
  assert.equal(payrollReportRangeProblem("2026-01", "2026-12"), null);
  assert.match(payrollReportRangeProblem("2026-01", "2027-01") ?? "", /at most 12/);
  assert.match(payrollReportRangeProblem("2026-05", "2026-04") ?? "", /after/);
  assert.match(payrollReportRangeProblem("2026-5", "2026-06") ?? "", /Choose/);
});
