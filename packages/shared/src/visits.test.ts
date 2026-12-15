import { test } from "node:test";
import assert from "node:assert/strict";
import { visitVerdict, type VisitMembership } from "./visits.ts";

const plan = (over: Partial<VisitMembership> = {}): VisitMembership => ({
  planName: "Gold",
  status: "ACTIVE",
  permittedDays: null,
  visitLimit: null,
  visitsUsed: 3,
  ...over,
});

test("a running plan with no limits lets the person in", () => {
  assert.deepEqual(visitVerdict([plan()], 2), { allowed: true, reason: null, planName: "Gold" });
});

test("no membership, stopped, not started and expired are refused with a reason", () => {
  assert.equal(visitVerdict([], 1).reason, "No membership");
  assert.equal(visitVerdict([plan({ status: "STOPPED" })], 1).reason, "Membership is stopped");
  assert.equal(visitVerdict([plan({ status: "PENDING" })], 1).reason, "Membership has not started");
  assert.equal(visitVerdict([plan({ status: "EXPIRED" })], 1).reason, "Membership expired");
});

test("permitted days decide the weekday", () => {
  const weekdays = plan({ permittedDays: [1, 2, 3, 4, 5] });
  assert.equal(visitVerdict([weekdays], 3).allowed, true);
  assert.equal(visitVerdict([weekdays], 0).reason, "Plan does not allow Sun");
});

test("the visit limit is reached only when more days were used than allowed", () => {
  assert.equal(visitVerdict([plan({ visitLimit: 10, visitsUsed: 10 })], 1).allowed, true);
  assert.equal(visitVerdict([plan({ visitLimit: 10, visitsUsed: 11 })], 1).reason, "Visit limit reached (11 of 10)");
});

test("another running plan can let them in", () => {
  const spent = plan({ planName: "10 visits", visitLimit: 10, visitsUsed: 11 });
  assert.equal(visitVerdict([spent, plan({ planName: "Monthly" })], 1).planName, "Monthly");
});
