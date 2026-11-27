import { test } from "node:test";
import assert from "node:assert/strict";
import { expiryAction, validityStatus } from "./company-validity.ts";

test("status follows the end date", () => {
  assert.equal(validityStatus(null, "2026-11-01"), "NO_END");
  assert.equal(validityStatus("2026-12-31", "2026-11-01"), "ACTIVE");
  assert.equal(validityStatus("2026-11-15", "2026-11-01"), "EXPIRING");
  assert.equal(validityStatus("2026-11-01", "2026-11-01"), "EXPIRING");
  assert.equal(validityStatus("2026-10-31", "2026-11-01"), "EXPIRED");
});

test("warnings go out 14 and 3 days before, once for a date", () => {
  const validUntil = "2026-11-30";
  assert.equal(expiryAction({ validUntil }, "2026-11-15"), null);
  assert.deepEqual(expiryAction({ validUntil }, "2026-11-16"), { kind: "warn", stage: "early", daysLeft: 14 });
  assert.equal(expiryAction({ validUntil, warnedEarlyFor: validUntil }, "2026-11-20"), null);
  assert.deepEqual(expiryAction({ validUntil, warnedEarlyFor: validUntil }, "2026-11-30"), { kind: "warn", stage: "late", daysLeft: 0 });
  // A new date is warned about again.
  assert.ok(expiryAction({ validUntil: "2026-12-05", warnedEarlyFor: validUntil }, "2026-11-25"));
});

test("suspended the day after, once, and never without an end date", () => {
  const validUntil = "2026-11-30";
  assert.deepEqual(expiryAction({ validUntil }, "2026-12-01"), { kind: "suspend" });
  assert.equal(expiryAction({ validUntil, handledFor: validUntil }, "2026-12-10"), null);
  assert.equal(expiryAction({ validUntil: null }, "2030-01-01"), null);
});
