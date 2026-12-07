import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accountNumberProblem,
  currencyProblem,
  formatAmount,
  normalizeAccountNumber,
  salaryAmountProblem,
  salaryDateProblem,
  salaryOn,
} from "./payroll.ts";

test("salary amounts: plain numbers above zero, up to three decimals", () => {
  for (const ok of ["6000", "6000.5", "125.500", "9999999999.999"]) assert.equal(salaryAmountProblem(ok), null, ok);
  for (const bad of ["", "0", "0.000", "-5", "6,000", "6000.1234", "1e3", "99999999999", " 5"]) assert.ok(salaryAmountProblem(bad), bad);
});

test("salary dates must be real days", () => {
  assert.equal(salaryDateProblem("2028-02-29"), null);
  for (const bad of ["2027-02-29", "2026-13-01", "01-12-2026", "1999-12-31", "2101-01-01", ""]) assert.ok(salaryDateProblem(bad), bad);
});

test("currency codes and account numbers", () => {
  assert.equal(currencyProblem("AED"), null);
  assert.ok(currencyProblem("aed"));
  assert.equal(normalizeAccountNumber(" ae07 0331-2345 "), "AE0703312345");
  assert.equal(accountNumberProblem("AE0703312345"), null);
  for (const bad of ["123", "12*45", "A".repeat(35)]) assert.ok(accountNumberProblem(bad), bad);
});

test("the salary in force is the latest one that has started", () => {
  const list = [{ effectiveFrom: "2026-06-01" }, { effectiveFrom: "2026-01-01" }, { effectiveFrom: "2027-01-01" }];
  assert.equal(salaryOn(list, "2026-12-07")?.effectiveFrom, "2026-06-01");
  assert.equal(salaryOn(list, "2026-06-01")?.effectiveFrom, "2026-06-01");
  assert.equal(salaryOn(list, "2025-12-31"), null);
});

test("amounts are shown with two decimals, three only when used", () => {
  assert.equal(formatAmount("6000.000"), "6,000.00");
  assert.equal(formatAmount("125.125"), "125.125");
});
