import { test } from "node:test";
import assert from "node:assert/strict";
import { balanceFor, employedDaysInYear, entitlement, isPaidLeave, leaveShortfall, trackedTypes, validateAdjustment, validateAllowance } from "./leave.ts";
import { leaveTypeLabel, leaveTypeNameProblem } from "./requests.ts";

test("employed days: whole year, joined mid-year, left mid-year, outside the year", () => {
  assert.equal(employedDaysInYear(2026, null, null), 365);
  assert.equal(employedDaysInYear(2028, null, null), 366);
  assert.equal(employedDaysInYear(2026, "2026-07-01", null), 184);
  assert.equal(employedDaysInYear(2026, null, "2026-01-31"), 31);
  assert.equal(employedDaysInYear(2026, "2027-01-05", null), 0);
  assert.equal(employedDaysInYear(2026, null, "2025-12-31"), 0);
  assert.equal(employedDaysInYear(2026, "2020-03-01", null), 365);
});

test("entitlement: full year upfront, a joiner gets their share to the half day", () => {
  assert.equal(entitlement(30, 2026, "2019-05-01", null), 30);
  assert.equal(entitlement(30, 2026, "2026-07-01", null), 15);
  assert.equal(entitlement(21, 2026, "2026-10-01", null), 5.5);
  assert.equal(entitlement(30, 2026, "2027-02-01", null), 0);
});

test("balance: allowance plus adjustment minus taken; no allowance means no limit", () => {
  const employee = { joinDate: null, endDate: null };
  assert.deepEqual(balanceFor({ leaveType: "ANNUAL", daysPerYear: 30 }, 2026, employee, { adjusted: 2, taken: 10, booked: 4, pending: 3 }), {
    entitled: 30,
    adjusted: 2,
    taken: 10,
    booked: 4,
    pending: 3,
    remaining: 22,
    available: 15,
  });
  // More booked than is left shows as nothing available, not a negative number.
  assert.equal(balanceFor({ leaveType: "ANNUAL", daysPerYear: 2 }, 2026, employee, { adjusted: 0, taken: 1, booked: 3, pending: 0 }).available, 0);
  const unlimited = balanceFor(undefined, 2026, employee, { adjusted: 0, taken: 4, booked: 1, pending: 0 });
  assert.equal(unlimited.remaining, null);
  assert.equal(unlimited.available, null);
});

test("tracked types and input checks", () => {
  assert.deepEqual(trackedTypes([{ leaveType: "SICK", daysPerYear: 15 }, { leaveType: "ANNUAL", daysPerYear: 30 }, { leaveType: "UNPAID", daysPerYear: null }]), ["SICK", "ANNUAL"]);
  assert.equal(validateAllowance(30), null);
  assert.equal(validateAllowance(null), null);
  assert.ok(validateAllowance(2.3));
  assert.ok(validateAllowance(-1));
  assert.equal(validateAdjustment(-1.5), null);
  assert.ok(validateAdjustment(0));
});

test("leaveShortfall: only working days count, each once", () => {
  // Monday 7 to Friday 11 December are working days; 12 and 13 are the weekend.
  const working = new Set(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"]);
  const ask = (allowance: number, booked: string[], asked: string[]) => leaveShortfall({ allowance, booked, asked, working });
  assert.equal(ask(2, [], ["2026-12-07", "2026-12-08"]), null);
  assert.deepEqual(ask(1, [], ["2026-12-07", "2026-12-08"]), { available: 1, needed: 2 });
  // A weekend uses nothing, even with nothing left.
  assert.equal(ask(0, [], ["2026-12-12", "2026-12-13"]), null);
  assert.deepEqual(ask(2, ["2026-12-07"], ["2026-12-09", "2026-12-10"]), { available: 1, needed: 2 });
  assert.equal(ask(1, ["2026-12-07"], ["2026-12-07"]), null);
  // Half days: one and a half left is not enough for two.
  assert.deepEqual(ask(1.5, [], ["2026-12-07", "2026-12-08"]), { available: 1.5, needed: 2 });
  // Already over (days were taken away afterwards): shown as nothing left.
  assert.deepEqual(ask(0, ["2026-12-07"], ["2026-12-08"]), { available: 0, needed: 1 });
});

test("company leave types: label and name checks", () => {
  assert.equal(leaveTypeLabel("ANNUAL"), "Annual leave");
  assert.equal(leaveTypeLabel("Hajj leave"), "Hajj leave");
  assert.equal(leaveTypeNameProblem("Hajj leave"), null);
  assert.ok(leaveTypeNameProblem("annual LEAVE"));
  assert.ok(leaveTypeNameProblem("sick"));
  assert.ok(leaveTypeNameProblem("Hajj leave", ["hajj leave"]));
  assert.ok(leaveTypeNameProblem("x"));
});

test("paid leave: paid unless switched off, and Unpaid leave never", () => {
  assert.equal(isPaidLeave("SICK"), true);
  assert.equal(isPaidLeave("Hajj leave", null), true);
  assert.equal(isPaidLeave("CASUAL", false), false);
  assert.equal(isPaidLeave("UNPAID"), false);
  assert.equal(isPaidLeave("UNPAID", true), false);
});
