import { test } from "node:test";
import assert from "node:assert/strict";
import { isLocked, lockProblem, lockedBefore, validateLockDay } from "./attendance-lock.ts";

test("from the lock day on, last month is closed; before it, the month before", () => {
  assert.equal(lockedBefore("2026-11-26", 5), "2026-11-01");
  assert.equal(lockedBefore("2026-11-05", 5), "2026-11-01");
  assert.equal(lockedBefore("2026-11-04", 5), "2026-10-01");
  assert.equal(lockedBefore("2026-01-03", 5), "2025-12-01");
  assert.equal(lockedBefore("2026-11-26", null), null);
});

test("locked dates and the message", () => {
  assert.equal(isLocked("2026-10-31", "2026-11-01"), true);
  assert.equal(isLocked("2026-11-01", "2026-11-01"), false);
  assert.equal(isLocked("2020-01-01", null), false);
  assert.equal(lockProblem(["2026-11-02"], "2026-11-01"), null);
  assert.match(lockProblem(["2026-10-30", "2026-10-31", "2026-11-01"], "2026-11-01")!, /2026-10-30 and 1 more/);
});

test("lock day must fit every month", () => {
  assert.equal(validateLockDay(28), null);
  assert.equal(validateLockDay(null), null);
  assert.ok(validateLockDay(29));
  assert.ok(validateLockDay(0));
});
