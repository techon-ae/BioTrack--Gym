import { test } from "node:test";
import assert from "node:assert/strict";
import { paidMinutes, roundMinutes, splitLevels, validateOtLevels, weekOvertime, weeklyOvertime, type OtLevelRule } from "./overtime.ts";

const RULE: OtLevelRule = { level1UpTo: 120, level2UpTo: 240, rates: [1.25, 1.5, 2] };

test("rounding: down, nearest, up, none", () => {
  assert.equal(roundMinutes(44, 15, "DOWN"), 30);
  assert.equal(roundMinutes(38, 15, "NEAREST"), 45);
  assert.equal(roundMinutes(31, 30, "UP"), 60);
  assert.equal(roundMinutes(44, null, "DOWN"), 44);
  assert.equal(roundMinutes(0, 15, "UP"), 0);
});

test("levels: first part, middle part, the rest", () => {
  assert.deepEqual(splitLevels(90, RULE), [90, 0, 0]);
  assert.deepEqual(splitLevels(180, RULE), [120, 60, 0]);
  assert.deepEqual(splitLevels(300, RULE), [120, 120, 60]);
  assert.deepEqual(splitLevels(300, { ...RULE, level2UpTo: null }), [120, 180, 0]);
  assert.deepEqual(splitLevels(300, undefined), [300, 0, 0]);
  assert.deepEqual(splitLevels(0, RULE), [0, 0, 0]);
});

test("paid minutes use each level's rate", () => {
  assert.equal(paidMinutes([120, 120, 60], RULE), 150 + 180 + 120);
  assert.equal(paidMinutes([60, 0, 0], undefined), 60);
});

test("weekly overtime: beyond the hours of the week, capped", () => {
  assert.equal(weeklyOvertime(50 * 60, 48 * 60, null), 120);
  assert.equal(weeklyOvertime(60 * 60, 48 * 60, 180), 180);
  assert.equal(weeklyOvertime(40 * 60, 48 * 60, null), 0);
  assert.equal(weeklyOvertime(60 * 60, null, null), 0);
});

test("level rules are checked", () => {
  assert.deepEqual(validateOtLevels({ workday: RULE }, 15), []);
  assert.equal(validateOtLevels({ workday: { ...RULE, level2UpTo: 60 } }, null).length, 1);
  assert.equal(validateOtLevels({ weekend: { level1UpTo: null, level2UpTo: 60, rates: [1, 1, 1] } }, null).length, 1);
  assert.equal(validateOtLevels({}, 500).length, 1);
});

test("weekly overtime on top of daily: no minute paid twice, weekly levels and rates", () => {
  const rules = {
    weeklyOtEnabled: true,
    weeklyOtMinMinutes: 48 * 60,
    weeklyOtMaxMinutes: null,
    otRoundUnit: null,
    otRoundMode: "DOWN" as const,
    otLevels: { weekly: { level1UpTo: 60, level2UpTo: null, rates: [1.5, 2, 2] as [number, number, number] } },
  };
  assert.deepEqual(weekOvertime(54 * 60, 4 * 60, rules), { total: 360, extra: 120, split: [60, 60, 0], paid: 210 });
  assert.equal(weekOvertime(54 * 60, 10 * 60, rules).extra, 0);
  assert.equal(weekOvertime(54 * 60, 0, { ...rules, weeklyOtMaxMinutes: 180 }).total, 180);
  assert.equal(weekOvertime(54 * 60, 0, { ...rules, weeklyOtEnabled: false }).total, 0);
  assert.equal(weekOvertime(54 * 60, 0, null).paid, 0);
});
