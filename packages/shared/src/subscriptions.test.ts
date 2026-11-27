import { test } from "node:test";
import assert from "node:assert/strict";
import { currentSubscription, expiryAction, periodEnd, subscriptionStatus } from "./subscriptions.ts";

test("the end of a billing period", () => {
  assert.equal(periodEnd("2026-11-27", "MONTHLY"), "2026-12-26");
  assert.equal(periodEnd("2026-12-01", "MONTHLY"), "2026-12-31");
  assert.equal(periodEnd("2027-01-31", "MONTHLY"), "2027-02-28");
  assert.equal(periodEnd("2026-11-27", "YEARLY"), "2027-11-26");
  assert.equal(periodEnd("2028-02-29", "YEARLY"), "2029-02-28");
});

test("status follows the dates", () => {
  const s = { startsOn: "2026-11-01", endsOn: "2026-12-31" };
  assert.equal(subscriptionStatus(s, "2026-10-31"), "UPCOMING");
  assert.equal(subscriptionStatus(s, "2026-11-01"), "ACTIVE");
  assert.equal(subscriptionStatus(s, "2026-12-17"), "EXPIRING");
  assert.equal(subscriptionStatus(s, "2026-12-31"), "EXPIRING");
  assert.equal(subscriptionStatus(s, "2027-01-01"), "EXPIRED");
  assert.equal(subscriptionStatus({ ...s, cancelledAt: "2026-11-05" }, "2026-11-10"), "CANCELLED");
});

test("the current subscription is the covering one, then the next, then the last ended", () => {
  const old = { startsOn: "2025-01-01", endsOn: "2025-12-31" };
  const now = { startsOn: "2026-01-01", endsOn: "2026-12-31" };
  const next = { startsOn: "2027-01-01", endsOn: "2027-12-31" };
  assert.equal(currentSubscription([old, next, now], "2026-06-01"), now);
  assert.equal(currentSubscription([old, next], "2026-06-01"), next);
  assert.equal(currentSubscription([old], "2026-06-01"), old);
  assert.equal(currentSubscription([{ ...now, cancelledAt: "x" }], "2026-06-01"), null);
});

test("warnings go out 14 and 3 days before the end, unless a renewal follows", () => {
  const s = { startsOn: "2026-11-01", endsOn: "2026-11-30" };
  assert.equal(expiryAction([s], "2026-11-15"), null);
  const early = expiryAction([s], "2026-11-16");
  assert.ok(early?.kind === "warn" && early.stage === "early" && early.daysLeft === 14);
  const late = expiryAction([s], "2026-11-30");
  assert.ok(late?.kind === "warn" && late.stage === "late" && late.daysLeft === 0);
  assert.equal(expiryAction([s, { startsOn: "2026-12-01", endsOn: "2026-12-31" }], "2026-11-29"), null);
  assert.ok(expiryAction([s, { startsOn: "2026-12-10", endsOn: "2026-12-31" }], "2026-11-29"));
});

test("the company is suspended the day after the end, once", () => {
  const s = { startsOn: "2026-11-01", endsOn: "2026-11-30" };
  assert.equal(expiryAction([s], "2026-12-01")?.kind, "suspend");
  assert.equal(expiryAction([{ ...s, expiryHandledAt: "2026-12-01" }], "2026-12-05"), null);
  assert.equal(expiryAction([], "2026-12-01"), null);
  // A gap before the next period still suspends; the next period reactivates.
  assert.equal(expiryAction([s, { startsOn: "2026-12-10", endsOn: "2026-12-31" }], "2026-12-01")?.kind, "suspend");
});

test("cancelling never suspends", () => {
  const old = { startsOn: "2026-01-01", endsOn: "2026-01-31" };
  const cancelled = { startsOn: "2026-02-01", endsOn: "2026-12-31", cancelledAt: "2026-06-15T10:00:00Z" };
  assert.equal(expiryAction([cancelled], "2026-11-01"), null);
  assert.equal(expiryAction([old, cancelled], "2026-11-01"), null);
});

test("a replaced cancelled subscription does not shield the one that follows it", () => {
  const dropped = { startsOn: "2026-01-01", endsOn: "2026-12-31", cancelledAt: "2026-01-02T10:00:00Z" };
  const month = { startsOn: "2026-01-02", endsOn: "2026-01-31" };
  assert.equal(expiryAction([dropped, month], "2026-02-01")?.kind, "suspend");
  // A renewal cancelled before the running period ended leaves nothing paid for.
  const renewal = { startsOn: "2026-02-01", endsOn: "2026-02-28", cancelledAt: "2026-01-20T10:00:00Z" };
  assert.equal(expiryAction([month, renewal], "2026-02-01")?.kind, "suspend");
});
