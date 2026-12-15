import { test } from "node:test";
import assert from "node:assert/strict";
import { dashboardRange, trendDates } from "./gym-dashboard.ts";

test("today, month and year end today", () => {
  assert.deepEqual(dashboardRange("today", "2026-12-15"), { from: "2026-12-15", to: "2026-12-15" });
  assert.deepEqual(dashboardRange("month", "2026-12-15"), { from: "2026-12-01", to: "2026-12-15" });
  assert.deepEqual(dashboardRange("year", "2026-12-15"), { from: "2026-01-01", to: "2026-12-15" });
});

test("custom needs two real dates in order and a sane length", () => {
  assert.deepEqual(dashboardRange("custom", "2026-12-15", { from: "2026-12-01", to: "2026-12-05" }), {
    from: "2026-12-01",
    to: "2026-12-05",
  });
  assert.equal(dashboardRange("custom", "2026-12-15", { from: "2026-12-05", to: "2026-12-01" }), null);
  assert.equal(dashboardRange("custom", "2026-12-15", { from: "2026-02-30", to: "2026-03-01" }), null);
  assert.equal(dashboardRange("custom", "2026-12-15", { from: "2020-01-01", to: "2026-12-15" }), null);
  assert.equal(dashboardRange("custom", "2026-12-15"), null);
});

test("trend is seven days ending today, across a month change", () => {
  assert.deepEqual(trendDates("2026-03-02"), [
    "2026-02-24",
    "2026-02-25",
    "2026-02-26",
    "2026-02-27",
    "2026-02-28",
    "2026-03-01",
    "2026-03-02",
  ]);
});

test("isExpiryDays accepts whole days from 1 to 90 only", async () => {
  const { isExpiryDays } = await import("./gym-dashboard.ts");
  for (const ok of [1, 7, 45, 90]) assert.equal(isExpiryDays(ok), true);
  for (const bad of [0, -3, 91, 2.5, NaN, "7", null]) assert.equal(isExpiryDays(bad), false);
});
