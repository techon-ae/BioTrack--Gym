import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateFormula, formulaEffect, parseFormula, structureProblem, tryFormula, type FormulaKind } from "./payroll-formulas.ts";

const value = (text: string, values: Record<string, number> = {}, kind: FormulaKind = "INCREASE") => {
  const parsed = parseFormula(text, kind);
  assert.ok(parsed.ok, parsed.ok ? "" : parsed.error);
  const result = evaluateFormula(parsed.node, values);
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result.value;
};

const problem = (text: string, kind: FormulaKind = "INCREASE") => {
  const result = tryFormula(text, kind);
  assert.equal(result.ok, false, `${text} should be refused`);
  return result.ok ? "" : result.error;
};

test("arithmetic follows the usual order", () => {
  assert.equal(value("2 + 3 * 4"), 14);
  assert.equal(value("(2 + 3) * 4"), 20);
  assert.equal(value("10 - 4 - 3"), 3);
  assert.equal(value("100 / 10 / 5"), 2);
  assert.equal(value("-2 * -3"), 6);
  assert.equal(value("min(5, 2, 9) + max(1, 7)"), 9);
});

test("variables, comparisons and the manual's examples", () => {
  const figures = { basic_salary: 6000, required_hours: 240, late_hours: 2, absent_days: 0 };
  assert.equal(value("(basic_salary / required_hours) * late_hours", figures), 50);
  assert.equal(value("Basic_Salary / 30", figures), 200);
  assert.equal(value("(absent_days <= 0) * 500", figures), 500);
  assert.equal(value("(late_hours > 3) * 100", figures), 0);
});

test("only listed variables can be named, and nothing runs as code", () => {
  for (const text of ["constructor", "process.exit()", "basic_salary; 1", "salary", "2 ** 3", "a => 1", "1e5", '"x"']) problem(text);
  assert.match(problem("leave_days"), /not a variable/);
  assert.equal(tryFormula("leave_days * 10", "LEAVE").ok, true);
});

test("mistakes are explained", () => {
  assert.equal(problem(""), "Enter a formula.");
  assert.match(problem("(1 + 2"), /missing/);
  assert.match(problem("1 +"), /ends too soon/);
  assert.match(problem("1 2"), /wrong place/);
  assert.match(problem("min(1)"), /two or more/);
  assert.match(problem("5 / half_days"), /divides by zero/);
  assert.match(problem("1+".repeat(300) + "1"), /under 500/);
});

test("the kind decides whether pay goes up or down, except for leave", () => {
  assert.equal(formulaEffect("OVERTIME", "SUBTRACT"), "ADD");
  assert.equal(formulaEffect("EXCEPTION"), "SUBTRACT");
  assert.equal(formulaEffect("LEAVE"), "SUBTRACT");
  assert.equal(formulaEffect("LEAVE", "ADD"), "ADD");
});

test("one person cannot have two formulas for the same leave type", () => {
  const leave = (name: string, leaveType: string) => ({ name, leaveType, kind: "LEAVE" as const });
  const overtime = { name: "OT", leaveType: null, kind: "OVERTIME" as const };
  assert.equal(structureProblem([overtime, { ...overtime, name: "OT2" }, leave("A", "SICK"), leave("B", "UNPAID")]), null);
  assert.match(structureProblem([leave("A", "SICK"), leave("B", "SICK")]) ?? "", /same leave type/);
});
