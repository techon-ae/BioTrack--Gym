import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateRequest,
  approvalStep,
  requestWorkDates,
  nextDay,
  isRealDate,
  isRealDateTime,
  canDecide,
  canRevoke,
  toLocalDateTime,
  storedToInput,
  type RequestInput,
} from "./requests.ts";

const base = { employeeId: "e1" };

test("manual log needs a real time and a punch state", () => {
  assert.deepEqual(validateRequest({ ...base, type: "MANUAL_LOG", punchTime: "2026-11-09T19:00", punchState: "CHECK_OUT" }), []);
  assert.equal(validateRequest({ ...base, type: "MANUAL_LOG", punchTime: "2026-02-31T19:00", punchState: "CHECK_OUT" }).length, 1);
  assert.equal(validateRequest({ ...base, type: "MANUAL_LOG", punchTime: "2026-11-09T19:00", punchState: "UNKNOWN" }).length, 1);
});

test("leave: last day not before first, and capped", () => {
  assert.deepEqual(validateRequest({ ...base, type: "LEAVE", startDate: "2026-11-10", endDate: "2026-11-10" }), []);
  assert.match(validateRequest({ ...base, type: "LEAVE", startDate: "2026-11-10", endDate: "2026-11-09" })[0], /before/);
  assert.match(validateRequest({ ...base, type: "LEAVE", startDate: "2026-01-01", endDate: "2027-12-31" })[0], /at most/);
});

test("overtime and training: end after start, within limits", () => {
  assert.deepEqual(validateRequest({ ...base, type: "OVERTIME", startAt: "2026-11-09T17:00", endAt: "2026-11-09T19:00" }), []);
  assert.match(validateRequest({ ...base, type: "OVERTIME", startAt: "2026-11-09T17:00", endAt: "2026-11-09T17:00" })[0], /after/);
  assert.match(validateRequest({ ...base, type: "OVERTIME", startAt: "2026-11-09T08:00", endAt: "2026-11-10T09:00" })[0], /24 hours/);
  assert.deepEqual(validateRequest({ ...base, type: "TRAINING", startAt: "2026-11-09T09:00", endAt: "2026-11-11T17:00" }), []);
});

test("employee and reason length are checked", () => {
  const input: RequestInput = { employeeId: "", type: "LEAVE", startDate: "2026-11-10", endDate: "2026-11-10", reason: "x".repeat(501) };
  assert.equal(validateRequest(input).length, 2);
});

test("work dates a request touches", () => {
  assert.deepEqual(requestWorkDates({ ...base, type: "MANUAL_LOG", punchTime: "2026-11-09T19:00" }), ["2026-11-09"]);
  assert.deepEqual(requestWorkDates({ ...base, type: "LEAVE", startDate: "2026-12-30", endDate: "2027-01-01" }), [
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
  ]);
  // Night overtime crosses midnight: both days.
  assert.deepEqual(requestWorkDates({ ...base, type: "OVERTIME", startAt: "2026-11-09T22:00", endAt: "2026-11-10T02:00" }), [
    "2026-11-09",
    "2026-11-10",
  ]);
  // Ending exactly at midnight does not touch the next day.
  assert.deepEqual(requestWorkDates({ ...base, type: "OVERTIME", startAt: "2026-11-09T20:00", endAt: "2026-11-10T00:00" }), [
    "2026-11-09",
  ]);
});

test("date helpers", () => {
  assert.equal(nextDay("2026-12-31"), "2027-01-01");
  assert.equal(isRealDate("2028-02-29"), true);
  assert.equal(isRealDate("2026-02-29"), false);
  assert.equal(isRealDateTime("2026-11-09T24:00"), false);
});

test("stored UTC values go back to branch wall-clock time", () => {
  // Asia/Dubai is UTC+4 all year.
  assert.equal(toLocalDateTime("2026-11-09T15:00:00Z", "Asia/Dubai"), "2026-11-09T19:00");
  const leave = storedToInput(
    {
      type: "LEAVE",
      employeeId: "e1",
      punchTime: null,
      punchState: null,
      startAt: "2026-11-09T20:00:00Z", // 2026-11-10 00:00 Dubai
      endAt: "2026-11-11T20:00:00Z", // 2026-11-12 00:00 Dubai, so the last day is the 11th
    },
    "Asia/Dubai"
  );
  assert.equal(leave.startDate, "2026-11-10");
  assert.equal(leave.endDate, "2026-11-11");
});

test("only pending can be decided, only approved can be revoked", () => {
  assert.equal(canDecide("PENDING"), true);
  assert.equal(canDecide("APPROVED"), false);
  assert.equal(canRevoke("APPROVED"), true);
  assert.equal(canRevoke("PENDING"), false);
});

test("approvalStep: one step, or the manager first and HR after", () => {
  const base = { twoStep: true, actorId: "u-hr", managerApprovedBy: null as string | null };
  assert.deepEqual(approvalStep({ ...base, twoStep: false, actorRole: "HR_ADMIN" }), { step: "FINAL" });
  assert.deepEqual(approvalStep({ ...base, actorRole: "MANAGER", actorId: "u-m" }), { step: "MANAGER" });
  assert.ok("refused" in approvalStep({ ...base, actorRole: "MANAGER", actorId: "u-m", managerApprovedBy: "u-m" }));
  assert.ok("refused" in approvalStep({ ...base, actorRole: "HR_ADMIN" }));
  assert.deepEqual(approvalStep({ ...base, actorRole: "HR_ADMIN", managerApprovedBy: "u-m" }), { step: "FINAL" });
  assert.deepEqual(approvalStep({ ...base, actorRole: "COMPANY_ADMIN" }), { step: "FINAL" });
  assert.ok("refused" in approvalStep({ ...base, actorRole: "COMPANY_ADMIN", actorId: "u-m", managerApprovedBy: "u-m" }));
});

test("shift change: a shift, whole days, at most 62 of them", () => {
  const base = { type: "SHIFT_CHANGE" as const, employeeId: "e1", shiftId: "s1", startDate: "2026-12-01", endDate: "2026-12-03" };
  assert.deepEqual(validateRequest(base), []);
  assert.match(validateRequest({ ...base, shiftId: null }).join(" "), /Choose the shift/);
  assert.match(validateRequest({ ...base, endDate: "2026-11-30" }).join(" "), /before the first day/);
  assert.match(validateRequest({ ...base, endDate: "2027-03-01" }).join(" "), /at most 62 days/);
  assert.deepEqual(requestWorkDates(base), ["2026-12-01", "2026-12-02", "2026-12-03"]);
  const stored = storedToInput(
    { type: "SHIFT_CHANGE", employeeId: "e1", punchTime: null, punchState: null, startAt: "2026-11-30T20:00:00Z", endAt: "2026-12-03T20:00:00Z" },
    "Asia/Dubai"
  );
  assert.deepEqual([stored.startDate, stored.endDate], ["2026-12-01", "2026-12-03"]);
});
