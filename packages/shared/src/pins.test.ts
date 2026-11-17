import { test } from "node:test";
import assert from "node:assert/strict";
import {
  admsUserDelete,
  admsUserUpsert,
  deviceName,
  pickEmployeeForPin,
  pinDeviceProblem,
  pinProblem,
  suggestPin,
  type PinCandidate,
} from "./pins.ts";

test("pinProblem: letters and digits up to 20", () => {
  assert.equal(pinProblem("1050"), null);
  assert.equal(pinProblem("AB12"), null);
  assert.equal(pinProblem("  1050  "), null);
  assert.match(pinProblem("")!, /Enter an Employee ID/);
  assert.match(pinProblem("10 50")!, /letters and numbers only/);
  assert.match(pinProblem("10-50")!, /letters and numbers only/);
  assert.match(pinProblem("1".repeat(21))!, /at most 20/);
});

test("pinDeviceProblem: ZKTeco takes digits only, up to 9; unknown brands use the global rule", () => {
  assert.equal(pinDeviceProblem("123456789", "ZKTECO_ADMS"), null);
  assert.match(pinDeviceProblem("1234567890", "ZKTECO_ADMS")!, /up to 9 digits/);
  assert.match(pinDeviceProblem("AB12", "ZKTECO_PULL")!, /numbers only/);
  assert.equal(pinDeviceProblem("AB12", "GENERIC_JSON"), null);
});

test("suggestPin: one above the highest number, at least 1001, letters ignored", () => {
  assert.equal(suggestPin([]), "1001");
  assert.equal(suggestPin(["1", "2", "5"]), "1001");
  assert.equal(suggestPin(["1050", "1003", "AB99"]), "1051");
  assert.equal(suggestPin(["20000"]), "20001");
});

const old: PinCandidate = { id: "old", status: "TERMINATED", joinDate: "2025-01-01", endDate: "2026-10-31" };
const fresh: PinCandidate = { id: "new", status: "ACTIVE", joinDate: "2026-11-05", endDate: null };

test("pickEmployeeForPin: a reused PIN goes to whoever was employed that day", () => {
  assert.equal(pickEmployeeForPin([old, fresh], "2026-11-10"), "new");
  assert.equal(pickEmployeeForPin([fresh, old], "2026-11-10"), "new");
  // A late upload of a punch from before the leaver's last day still goes to the leaver.
  assert.equal(pickEmployeeForPin([fresh, old], "2026-10-20"), "old");
  // Between the two (nobody employed): the current holder, never a random one.
  assert.equal(pickEmployeeForPin([old, fresh], "2026-11-02"), "new");
  assert.equal(pickEmployeeForPin([old], "2026-11-10"), null);
  assert.equal(pickEmployeeForPin([], "2026-11-10"), null);
});

test("pickEmployeeForPin: no dates means always employed", () => {
  const a: PinCandidate = { id: "a", status: "ACTIVE", joinDate: null, endDate: null };
  assert.equal(pickEmployeeForPin([a], "2020-01-01"), "a");
});

test("ADMS user commands: tab separated, names cleaned and short, no privilege", () => {
  assert.equal(admsUserUpsert("1050", "Ravi Kumar"), "DATA UPDATE USERINFO PIN=1050\tName=Ravi Kumar");
  assert.equal(admsUserDelete("1050"), "DATA DELETE USERINFO PIN=1050");
  assert.equal(deviceName("A\tB\nC=D"), "A B C D");
  assert.equal(deviceName("x".repeat(40)).length, 24);
  assert.ok(!admsUserUpsert("1", "Admin").includes("Pri"));
});
