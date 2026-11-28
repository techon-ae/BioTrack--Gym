import { test } from "node:test";
import assert from "node:assert/strict";
import { employmentEnded, endedPins, type PinHolder } from "./employment.ts";

// 28 November 2026, 01:00 in Dubai (still the 27th in UTC).
const NOW = new Date("2026-11-27T21:00:00Z");
const holder = (pin: string, status: string, endDate: string | null, timeZone = "Asia/Dubai"): PinHolder => ({ pin, status, endDate, timeZone });

test("employmentEnded: only after the last working day, in the given time zone", () => {
  assert.equal(employmentEnded("TERMINATED", "2026-11-27", "Asia/Dubai", NOW), true);
  assert.equal(employmentEnded("TERMINATED", "2026-11-28", "Asia/Dubai", NOW), false);
  assert.equal(employmentEnded("TERMINATED", "2026-11-27", "UTC", NOW), false);
  assert.equal(employmentEnded("TERMINATED", null, "Asia/Dubai", NOW), true);
  assert.equal(employmentEnded("ACTIVE", "2026-11-01", "Asia/Dubai", NOW), false);
  assert.equal(employmentEnded("INACTIVE", "2026-11-01", "Asia/Dubai", NOW), false);
  assert.equal(employmentEnded(null, null, null, NOW), false);
});

test("endedPins: leavers only, and never an ID that someone else holds now", () => {
  const pins = endedPins(
    [
      holder("1001", "TERMINATED", "2026-11-20"),
      holder("1002", "TERMINATED", "2026-11-30"), // still working out their notice
      holder("1003", "ACTIVE", null),
      holder("1004", "INACTIVE", null),
      holder("1005", "TERMINATED", "2026-11-01"), // the ID was given to a new person
      holder("1005", "ACTIVE", null),
      holder("1006", "TERMINATED", "2026-10-01"), // two leavers held it
      holder("1006", "TERMINATED", "2026-11-01"),
    ],
    NOW
  );
  assert.deepEqual([...pins].sort(), ["1001", "1006"]);
});
