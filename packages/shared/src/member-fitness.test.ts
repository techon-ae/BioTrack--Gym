import test from "node:test";
import assert from "node:assert/strict";
import { ageOn, bmiBand, bmiOf } from "./member-fitness.ts";

test("age counts whole years and waits for the birthday", () => {
  assert.equal(ageOn("1990-05-20", "2026-05-19"), 35);
  assert.equal(ageOn("1990-05-20", "2026-05-20"), 36);
  assert.equal(ageOn(null, "2026-05-20"), null);
  assert.equal(ageOn("2030-01-01", "2026-05-20"), null);
});

test("bmi from height and weight, with its band", () => {
  assert.equal(bmiOf(180, 81), 25);
  assert.equal(bmiOf("170", "65"), 22.5);
  assert.equal(bmiOf(null, 70), null);
  assert.equal(bmiBand(17), "Underweight");
  assert.equal(bmiBand(22), "Normal");
  assert.equal(bmiBand(27), "Overweight");
  assert.equal(bmiBand(31), "Obese");
});
