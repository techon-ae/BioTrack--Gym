import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NO_ATTENDANCE,
  calculatePay,
  currencyDecimals,
  payrollMonthDates,
  payrollMonthProblem,
  type PayInput,
} from "./payroll-run.ts";
import { formulaEffect, type FormulaKind, type PayrollFormula } from "./payroll-formulas.ts";

const attendance = { ...NO_ATTENDANCE, savedDays: 30, payableDays: 29, absentDays: 1, workingDays: 22, requiredMinutes: 10_560, overtimeMinutes: 600 };

const formula = (expression: string, kind: FormulaKind = "INCREASE", leaveType: string | null = null): PayrollFormula => ({
  id: expression,
  name: expression,
  kind,
  effect: formulaEffect(kind),
  leaveType,
  expression,
  remarks: null,
});

const input = (over: Partial<PayInput> = {}): PayInput => ({
  month: "2026-09",
  joinDate: null,
  endDate: null,
  salaries: [{ effectiveFrom: "2026-01-01", amount: "6000.000" }],
  formulas: [],
  attendance,
  currency: "AED",
  ...over,
});

const pay = (over: Partial<PayInput> = {}) => {
  const result = calculatePay(input(over));
  assert.ok(result);
  return result;
};

test("month dates and which months can be calculated", () => {
  assert.deepEqual(payrollMonthDates("2028-02"), { from: "2028-02-01", to: "2028-02-29", days: 29 });
  assert.equal(payrollMonthProblem("2026-09", "2026-10-01"), null);
  assert.match(payrollMonthProblem("2026-09", "2026-09-30") ?? "", /not over/);
  assert.match(payrollMonthProblem("2026-13", "2027-12-01") ?? "", /Choose/);
});

test("a full month pays the basic salary", () => {
  const result = pay();
  assert.equal(result.basic, "6000.00");
  assert.equal(result.net, "6000.00");
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.warnings, []);
});

test("joining or leaving inside the month pays by calendar days", () => {
  assert.equal(pay({ joinDate: "2026-09-16" }).basic, "3000.00");
  assert.equal(pay({ endDate: "2026-09-10" }).basic, "2000.00");
  assert.equal(pay({ joinDate: "2026-09-16" }).details.monthlySalary, "6000.00");
});

test("a raise inside the month counts each salary for its own days", () => {
  const result = pay({
    salaries: [
      { effectiveFrom: "2026-01-01", amount: "6000.000" },
      { effectiveFrom: "2026-09-16", amount: "9000.000" },
    ],
  });
  assert.equal(result.basic, "7500.00");
  assert.equal(result.details.monthlySalary, "7500.00");
  assert.deepEqual(
    result.details.salaries.map((s) => [s.days, s.from, s.to]),
    [
      [15, "2026-09-01", "2026-09-15"],
      [15, "2026-09-16", "2026-09-30"],
    ]
  );
});

test("days before the first salary are not paid and are pointed out", () => {
  const result = pay({ salaries: [{ effectiveFrom: "2026-09-21", amount: "6000.000" }] });
  assert.equal(result.basic, "2000.00");
  assert.match(result.warnings[0], /No salary for 20 days/);
});

test("nobody without a salary in the month is calculated", () => {
  assert.equal(calculatePay(input({ salaries: [] })), null);
  assert.equal(calculatePay(input({ salaries: [{ effectiveFrom: "2026-10-01", amount: "1.000" }] })), null);
  assert.equal(calculatePay(input({ joinDate: "2026-10-05" })), null);
});

test("formulas add and take away, each rounded before the total", () => {
  const result = pay({
    formulas: [
      formula("overtime_hours * basic_salary / required_hours * 1.25", "OVERTIME"),
      formula("absent_days * basic_salary / calendar_days", "EXCEPTION"),
      formula("100"),
    ],
  });
  assert.deepEqual(
    result.details.lines.map((l) => l.amount),
    ["426.14", "200.00", "100.00"]
  );
  assert.equal(result.additions, "526.14");
  assert.equal(result.deductions, "200.00");
  assert.equal(result.net, "6326.14");
});

test("a leave formula sees the days of its own leave type", () => {
  const result = pay({
    formulas: [formula("leave_days * 50", "LEAVE", "SICK")],
    attendance: { ...attendance, leaveDays: { SICK: 2, ANNUAL: 5 } },
  });
  assert.equal(result.deductions, "100.00");
});

test("a formula that cannot be worked out is a problem, not a zero", () => {
  const zero = pay({ formulas: [formula("basic_salary / required_hours")], attendance: { ...attendance, requiredMinutes: 0 } });
  assert.match(zero.problems[0], /divides by zero/);
  assert.equal(zero.details.lines[0].amount, null);

  const unknown = pay({ formulas: [formula("required_hours")], attendance: { ...attendance, requiredMinutes: null } });
  assert.match(unknown.problems[0], /Recalculate attendance/);

  const unused = pay({ formulas: [formula("100")], attendance: { ...attendance, requiredMinutes: null } });
  assert.deepEqual(unused.problems, []);

  assert.match(pay({ formulas: [formula("0 - 5")] }).problems[0], /below zero/);
});

test("deductions larger than the pay are a problem", () => {
  const result = pay({ formulas: [formula("7000", "DEDUCTION")] });
  assert.equal(result.net, "-1000.00");
  assert.match(result.problems[0], /more than the pay/);
});

test("amounts follow the currency's decimals", () => {
  assert.equal(currencyDecimals("KWD"), 3);
  assert.equal(currencyDecimals("AED"), 2);
  assert.equal(pay({ currency: "KWD", salaries: [{ effectiveFrom: "2026-01-01", amount: "1000.000" }], endDate: "2026-09-01" }).basic, "33.333");
  assert.equal(pay({ formulas: [formula("1.005")] }).additions, "1.01");
});

test("attendance that needs a look is warned about", () => {
  const result = pay({ attendance: { ...attendance, incompleteDays: 1, waitingDays: 2, unfinishedDays: 1 } });
  assert.equal(result.warnings.length, 3);
  assert.match(pay({ attendance: NO_ATTENDANCE }).warnings[0], /No attendance/);
});

test("totals too large to keep are a problem", () => {
  const result = pay({ formulas: [formula("6000000000"), formula("5000000000")] });
  assert.equal(result.additions, "6000000000.00");
  assert.match(result.problems[0], /total is too large/);
});
