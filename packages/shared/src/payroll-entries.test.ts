import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addMonths,
  entryLines,
  entryMonths,
  entryProblem,
  loanChangedMonths,
  loanMonths,
  loanProblem,
  loanSchedule,
  suggestInstalment,
  type PayrollEntryInput,
  type PayrollLoanInput,
} from "./payroll-entries.ts";
import { NO_ATTENDANCE, calculatePay } from "./payroll-run.ts";

const loan = (over: Partial<PayrollLoanInput> = {}): PayrollLoanInput => ({
  id: "L",
  name: "Car loan",
  amount: "1000",
  loanMonth: "2026-09",
  instalments: 3,
  instalmentAmount: "333.33",
  payWithSalary: false,
  closedFrom: null,
  skips: [],
  ...over,
});

const entry = (over: Partial<PayrollEntryInput> = {}): PayrollEntryInput => ({
  id: "E",
  kind: "EXTRA",
  name: "Bonus",
  effect: "ADD",
  amount: "500",
  month: "2026-10",
  ...over,
});

test("months: add and go back across years", () => {
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(addMonths("2026-05", 14), "2027-07");
});

test("instalments: even split, last one takes the rest", () => {
  assert.equal(suggestInstalment("1000", 3, 2), "333.33");
  assert.deepEqual(
    loanSchedule(loan(), 2).map((i) => [i.month, i.number, i.amount]),
    [
      ["2026-10", 1, "333.33"],
      ["2026-11", 2, "333.33"],
      ["2026-12", 3, "333.34"],
    ]
  );
});

test("instalments: a skipped month moves the rest one month later", () => {
  assert.deepEqual(
    loanSchedule(loan({ skips: ["2026-11"] }), 2).map((i) => i.month),
    ["2026-10", "2026-12", "2027-01"]
  );
});

test("instalments: a closed loan stops from the month it was closed", () => {
  assert.deepEqual(
    loanSchedule(loan({ closedFrom: "2026-11" }), 2).map((i) => i.month),
    ["2026-10"]
  );
});

test("lines: extra, advance and its recovery, reimbursement, loan paid and instalment", () => {
  const lines = entryLines(
    "2026-10",
    [
      entry(),
      entry({ id: "D", name: "Damage", effect: "SUBTRACT", amount: "100" }),
      entry({ id: "A", kind: "ADVANCE", name: "Advance", month: "2026-09", amount: "800" }),
      entry({ id: "A2", kind: "ADVANCE", name: "Advance", month: "2026-10", amount: "200" }),
      entry({ id: "R", kind: "REIMBURSEMENT", name: "Taxi", amount: "45.5" }),
      entry({ id: "old", month: "2026-08" }),
    ],
    [loan(), loan({ id: "L2", loanMonth: "2026-10", payWithSalary: true })],
    2
  );
  assert.deepEqual(
    lines.map((l) => [l.source, l.refId, l.effect, l.amount]),
    [
      ["EXTRA", "E", "ADD", "500"],
      ["EXTRA", "D", "SUBTRACT", "100"],
      ["ADVANCE_BACK", "A", "SUBTRACT", "800"],
      ["ADVANCE", "A2", "ADD", "200"],
      ["REIMBURSEMENT", "R", "ADD", "45.5"],
      ["LOAN_INSTALMENT", "L", "SUBTRACT", "333.33"],
      ["LOAN", "L2", "ADD", "1000"],
    ]
  );
});

test("months touched by an entry or a loan", () => {
  assert.deepEqual(entryMonths("ADVANCE", "2026-12"), ["2026-12", "2027-01"]);
  assert.deepEqual(entryMonths("EXTRA", "2026-12"), ["2026-12"]);
  assert.deepEqual(loanMonths(loan({ payWithSalary: true }), 2), ["2026-09", "2026-10", "2026-11", "2026-12"]);
});

test("checks: entries and loans", () => {
  assert.equal(entryProblem(entry()), null);
  assert.match(entryProblem(entry({ kind: "ADVANCE", effect: "SUBTRACT" })) ?? "", /Only an extra/);
  assert.match(entryProblem(entry({ amount: "0" })) ?? "", /above zero/);
  assert.match(entryProblem(entry({ amount: "1,000" })) ?? "", /without commas/);
  assert.match(entryProblem(entry({ month: "2026-13" })) ?? "", /month/);
  assert.match(entryProblem(entry({ name: " " })) ?? "", /name/);
  assert.equal(loanProblem(loan()), null);
  assert.match(loanProblem(loan({ instalments: 0 })) ?? "", /instalments/);
  assert.match(loanProblem(loan({ instalmentAmount: "600" })) ?? "", /before the last one/);
});

test("calculatePay: extras change the totals and are kept on the line", () => {
  const result = calculatePay({
    month: "2026-10",
    joinDate: null,
    endDate: null,
    salaries: [{ effectiveFrom: "2026-01-01", amount: "3000" }],
    formulas: [],
    attendance: { ...NO_ATTENDANCE, savedDays: 31 },
    currency: "AED",
    extras: [
      { source: "EXTRA", refId: "E", name: "Bonus", effect: "ADD", amount: "500" },
      { source: "LOAN_INSTALMENT", refId: "L", name: "Loan", effect: "SUBTRACT", amount: "333.333" },
    ],
  });
  assert.ok(result);
  assert.equal(result.additions, "500.00");
  assert.equal(result.deductions, "333.33");
  assert.equal(result.net, "3166.67");
  assert.equal(result.details.extras[1].amount, "333.33");
  assert.deepEqual(result.problems, []);
});

test("calculatePay: deductions above the pay are a problem", () => {
  const result = calculatePay({
    month: "2026-10",
    joinDate: null,
    endDate: null,
    salaries: [{ effectiveFrom: "2026-01-01", amount: "1000" }],
    formulas: [],
    attendance: { ...NO_ATTENDANCE, savedDays: 31 },
    currency: "AED",
    extras: [{ source: "EXTRA", refId: "E", name: "Fine", effect: "SUBTRACT", amount: "1500" }],
  });
  assert.ok(result?.problems.includes("Deductions are more than the pay."));
});

test("loan changes touch only the months whose pay changes", () => {
  const before = loan();
  assert.deepEqual(loanChangedMonths(null, before, 2), ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(loanChangedMonths(before, { ...before, closedFrom: "2026-12" }, 2), ["2026-12"]);
  assert.deepEqual(loanChangedMonths(before, { ...before, skips: ["2026-11"] }, 2), ["2026-11", "2026-12", "2027-01"]);
  assert.deepEqual(loanChangedMonths(before, { ...before, note: "x" } as PayrollLoanInput, 2), []);
});
