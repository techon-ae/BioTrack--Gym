import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activation,
  currentStatus,
  discountCents,
  discountUsable,
  expiryRange,
  normalizePermittedDays,
  permittedDaysText,
  planEndDate,
  renewalStart,
  stopProblem,
} from "./memberships.ts";

test("plan end date is the last day the member may come", () => {
  assert.equal(planEndDate("2026-01-15", 1, "MONTH"), "2026-02-14");
  assert.equal(planEndDate("2026-01-31", 1, "MONTH"), "2026-02-27");
  assert.equal(planEndDate("2026-01-01", 3, "MONTH"), "2026-03-31");
  assert.equal(planEndDate("2026-03-01", 1, "YEAR"), "2027-02-28");
  assert.equal(planEndDate("2026-12-14", 30, "DAY"), "2027-01-12");
  assert.equal(planEndDate("2026-12-14", 2, "WEEK"), "2026-12-27");
  assert.throws(() => planEndDate("2026-01-01", 0, "DAY"));
});

test("discounts never take off more than the price", () => {
  assert.equal(discountCents(80000, { type: "PERCENT", value: "10" }), 8000);
  assert.equal(discountCents(30000, { type: "AMOUNT", value: "50.00" }), 5000);
  assert.equal(discountCents(3000, { type: "AMOUNT", value: "50.00" }), 3000);
  assert.equal(discountCents(1999, { type: "PERCENT", value: "50" }), 1000);
  assert.equal(discountCents(1000, null), 0);
});

test("a discount is usable only while on, in its dates and for memberships", () => {
  const d = { isActive: true, appliesTo: "ALL" as const, validFrom: "2026-12-01", validUntil: "2026-12-31" };
  assert.equal(discountUsable(d, "2026-12-14"), true);
  assert.equal(discountUsable(d, "2027-01-01"), false);
  assert.equal(discountUsable({ ...d, appliesTo: "PRODUCT" }, "2026-12-14"), false);
  assert.equal(discountUsable({ ...d, isActive: false }, "2026-12-14"), false);
});

test("current status follows the dates unless stopped or cancelled", () => {
  const sub = { status: "ACTIVE" as const, startDate: "2026-12-01", endDate: "2026-12-31" };
  assert.equal(currentStatus(sub, "2026-11-30"), "PENDING");
  assert.equal(currentStatus(sub, "2026-12-31"), "ACTIVE");
  assert.equal(currentStatus(sub, "2027-01-01"), "EXPIRED");
  assert.equal(currentStatus({ ...sub, status: "STOPPED" }, "2027-01-01"), "STOPPED");
});

test("expiry filters", () => {
  assert.deepEqual(expiryRange("WEEK", "2026-12-14"), { from: "2026-12-14", to: "2026-12-20" });
  assert.deepEqual(expiryRange("MONTH", "2026-12-14"), { from: "2026-12-14", to: "2027-01-12" });
  assert.deepEqual(expiryRange("EXPIRED", "2026-12-14"), { to: "2026-12-13" });
  assert.equal(expiryRange("ALL", "2026-12-14"), null);
});

test("stopping needs an active membership with stop days left", () => {
  const sub = { status: "ACTIVE" as const, startDate: "2026-12-01", endDate: "2026-12-31", stopDaysUsed: 0, maxStopDays: 14 };
  assert.equal(stopProblem(sub, "2026-12-14"), null);
  assert.match(stopProblem({ ...sub, maxStopDays: 0 }, "2026-12-14") ?? "", /no stop days/);
  assert.match(stopProblem(sub, "2027-01-02") ?? "", /active/);
});

test("activation adds the stopped days, up to the days left", () => {
  const sub = { endDate: "2026-12-31", stoppedOn: "2026-12-10", stopDaysUsed: 0, maxStopDays: 14 };
  assert.deepEqual(activation(sub, "2026-12-17"), { stoppedDays: 7, newEndDate: "2027-01-07", stopDaysUsed: 7 });
  assert.deepEqual(activation({ ...sub, stopDaysUsed: 10 }, "2026-12-17"), { stoppedDays: 4, newEndDate: "2027-01-04", stopDaysUsed: 14 });
  assert.equal(activation(sub, "2026-12-10").stoppedDays, 0);
});

test("renewal starts after the old end, or today if that passed", () => {
  assert.equal(renewalStart("2026-12-31", "2026-12-14"), "2027-01-01");
  assert.equal(renewalStart("2026-12-01", "2026-12-14"), "2026-12-14");
});

test("permitted days", () => {
  assert.equal(normalizePermittedDays([0, 1, 2, 3, 4, 5, 6]), null);
  assert.deepEqual(normalizePermittedDays([5, 1, 1]), [1, 5]);
  assert.throws(() => normalizePermittedDays([7]));
  assert.throws(() => normalizePermittedDays([]));
  assert.equal(permittedDaysText(null), "Every day");
  assert.equal(permittedDaysText([5, 1]), "Mon, Fri");
});
