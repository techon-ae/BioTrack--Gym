import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_PUNCH_ACCURACY_M, decideWebPunch, distanceMeters, formatDistance, normalizeIp, type BranchArea } from "./geo.ts";

// Dubai Mall area, about 0.0045 degrees latitude is roughly 500 m.
const OFFICE = { lat: 25.1972, lng: 55.2744 };
const AREA: BranchArea = { ...OFFICE, radiusM: 200, allowedIps: [] };
const at = (dLat: number, accuracyM = 20) => ({ lat: OFFICE.lat + dLat, lng: OFFICE.lng, accuracyM });

test("distanceMeters: zero, and about 500 m for 0.0045 degrees of latitude", () => {
  assert.equal(distanceMeters(OFFICE, OFFICE), 0);
  const d = distanceMeters(OFFICE, { lat: OFFICE.lat + 0.0045, lng: OFFICE.lng });
  assert.ok(d > 490 && d < 510, `got ${d}`);
});

test("decideWebPunch: OFF always refuses", () => {
  const r = decideWebPunch("OFF", AREA, at(0), null);
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.reason, "OFF");
});

test("decideWebPunch: branch area accepts inside, refuses outside with the distance", () => {
  const inside = decideWebPunch("BRANCH_AREA", AREA, at(0.0005), null);
  assert.equal(inside.ok, true);
  const outside = decideWebPunch("BRANCH_AREA", AREA, at(0.0045), null);
  assert.equal(outside.ok, false);
  assert.equal(!outside.ok && outside.reason, "OUTSIDE_AREA");
  assert.match(!outside.ok ? outside.message : "", /500 m|49\d m|50\d m/);
});

test("decideWebPunch: branch area needs a location, a set branch, and enough accuracy", () => {
  const none = decideWebPunch("BRANCH_AREA", AREA, null, null);
  assert.equal(!none.ok && none.reason, "NO_LOCATION");
  const unset = decideWebPunch("BRANCH_AREA", { lat: null, lng: null, radiusM: 200, allowedIps: [] }, at(0), null);
  assert.equal(!unset.ok && unset.reason, "BRANCH_NOT_SET");
  const rough = decideWebPunch("BRANCH_AREA", AREA, at(0, 900), null);
  assert.equal(!rough.ok && rough.reason, "TOO_ROUGH");
});

test("decideWebPunch: anywhere accepts any place, but needs a precise location", () => {
  assert.equal(decideWebPunch("ANYWHERE", AREA, at(1), null).ok, true);
  assert.equal(decideWebPunch("ANYWHERE", null, at(1, MAX_PUNCH_ACCURACY_M), null).ok, true);
  const none = decideWebPunch("ANYWHERE", AREA, null, null);
  assert.equal(!none.ok && none.reason, "NO_LOCATION");
  const rough = decideWebPunch("ANYWHERE", AREA, at(1, MAX_PUNCH_ACCURACY_M + 1), null);
  assert.equal(!rough.ok && rough.reason, "TOO_ROUGH");
});

test("decideWebPunch: office IP list is enforced when set", () => {
  const withIps = { ...AREA, allowedIps: ["10.0.0.5"] };
  assert.equal(decideWebPunch("BRANCH_AREA", withIps, at(0), "::ffff:10.0.0.5").ok, true);
  const wrong = decideWebPunch("ANYWHERE", withIps, at(0), "8.8.8.8");
  assert.equal(!wrong.ok && wrong.reason, "WRONG_NETWORK");
});

test("helpers: normalizeIp and formatDistance", () => {
  assert.equal(normalizeIp("::ffff:192.168.1.2"), "192.168.1.2");
  assert.equal(normalizeIp("192.168.1.2"), "192.168.1.2");
  assert.equal(formatDistance(350), "350 m");
  assert.equal(formatDistance(1234), "1.2 km");
});
