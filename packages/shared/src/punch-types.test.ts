import { test } from "node:test";
import assert from "node:assert/strict";
import { APP_PUNCH_NAME, APP_PUNCH_SAVED, APP_PUNCH_STATES, isLeavingPunch, nextPunchState } from "./punch-types.ts";

test("six punch types, each with a name and a saved message", () => {
  assert.equal(APP_PUNCH_STATES.length, 6);
  for (const state of APP_PUNCH_STATES) assert.ok(APP_PUNCH_NAME[state] && APP_PUNCH_SAVED[state]);
});

test("the suggestion follows the last punch of the day", () => {
  assert.equal(nextPunchState(null), "CHECK_IN");
  assert.equal(nextPunchState("CHECK_IN"), "CHECK_OUT");
  assert.equal(nextPunchState("BREAK_OUT"), "BREAK_IN");
  assert.equal(nextPunchState("BREAK_IN"), "CHECK_OUT");
  assert.equal(nextPunchState("CHECK_OUT"), "CHECK_IN");
  assert.equal(nextPunchState("OT_IN"), "OT_OUT");
  assert.equal(nextPunchState("OT_OUT"), "CHECK_IN");
  // A terminal that does not say the direction.
  assert.equal(nextPunchState("UNKNOWN"), "CHECK_IN");
});

test("which punches are going away", () => {
  assert.deepEqual(APP_PUNCH_STATES.filter(isLeavingPunch), ["CHECK_OUT", "BREAK_OUT", "OT_OUT"]);
});
