import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deviceCommandSupport,
  memberDoorAccess,
  nextFreeSlot,
  subscriptionBlock,
  windowsProblem,
  windowsText,
  type AccessDoor,
  type AccessSubscription,
} from "./access-control.ts";
import {
  clearDataPayload,
  enrollPayload,
  parseFreeSizes,
  parseOptionReply,
  optionRequest,
  readUserAccess,
  timezonePayload,
  unlockPayload,
  withUserAccess,
} from "./zk-wire.ts";

const day = (d: number, from = "06:00", to = "23:00") => ({ day: d, from, to });

test("hours: one window per day, end after start", () => {
  assert.equal(windowsProblem([day(0), day(1)]), null);
  assert.match(windowsProblem([day(1), day(1)]) ?? "", /two windows/);
  assert.match(windowsProblem([day(2, "10:00", "09:00")]) ?? "", /after the start/);
  assert.match(windowsProblem([{ day: 9, from: "06:00", to: "07:00" }]) ?? "", /weekday/);
  assert.match(windowsProblem([day(1, "6:00", "07:00")]) ?? "", /times like/);
});

test("hours text and free slots", () => {
  assert.equal(windowsText([0, 1, 2, 3, 4, 5, 6].map((d) => day(d))), "Every day 06:00-23:00");
  assert.equal(windowsText([1, 2, 3, 4, 5].map((d) => day(d, "06:00", "22:00"))), "Mon-Fri 06:00-22:00");
  assert.equal(windowsText([]), "Never open");
  assert.equal(nextFreeSlot([]), 2);
  assert.equal(nextFreeSlot([2, 3, 5]), 4);
  assert.equal(nextFreeSlot(Array.from({ length: 49 }, (_, i) => i + 2)), null);
});

test("commands: TCP takes most, push only the confirmed ones", () => {
  assert.equal(deviceCommandSupport("REBOOT", "ZKTECO_PULL").ok, true);
  assert.equal(deviceCommandSupport("OPEN_DOOR", "ZKTECO_PULL").ok, true);
  assert.equal(deviceCommandSupport("IMPORT_FACES", "ZKTECO_PULL").ok, false);
  assert.equal(deviceCommandSupport("CLEAR_PHOTOS", "ZKTECO_PULL").ok, false);
  assert.equal(deviceCommandSupport("INFO", "ZKTECO_ADMS").ok, true);
  assert.equal(deviceCommandSupport("REBOOT", "ZKTECO_ADMS").ok, false);
  assert.equal(deviceCommandSupport("REBOOT", "TIMMY_WS").ok, false);
  assert.equal(deviceCommandSupport("EDIT_LICENSE", "TIMMY_WS").ok, true);
});

const sub = (over: Partial<AccessSubscription> = {}): AccessSubscription => ({
  status: "ACTIVE",
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  totalCents: 30000,
  paidCents: 30000,
  branchId: "b1",
  planDoorIds: [],
  planTimezoneSlot: null,
  ...over,
});
const door = (id: string, over: Partial<AccessDoor> = {}): AccessDoor => ({ id, branchId: "b1", isActive: true, timezoneSlot: null, ...over });
const TODAY = "2026-12-15";

test("access: active and paid opens every door of the branch", () => {
  const a = memberDoorAccess([sub()], [door("d1"), door("d2")], TODAY);
  assert.equal(a.allowed, true);
  assert.deepEqual(a.doorIds.sort(), ["d1", "d2"]);
  assert.deepEqual(a.timezoneSlots, []);
  assert.equal(a.until, "2026-12-31");
});

test("access: not paid, stopped, cancelled, not started, ended", () => {
  assert.equal(subscriptionBlock(sub({ paidCents: 100 }), TODAY), "Not paid in full.");
  assert.equal(subscriptionBlock(sub({ status: "STOPPED" }), TODAY), "Stopped.");
  assert.equal(subscriptionBlock(sub({ status: "CANCELLED" }), TODAY), "Cancelled.");
  assert.equal(subscriptionBlock(sub({ startDate: "2026-12-20" }), TODAY), "Not started yet.");
  assert.equal(subscriptionBlock(sub({ endDate: "2026-12-10" }), TODAY), "Ended.");
  assert.equal(memberDoorAccess([sub({ paidCents: 0 })], [door("d1")], TODAY).allowed, false);
  assert.equal(memberDoorAccess([], [door("d1")], TODAY).reason, "No membership.");
});

test("access: grace days keep an ended plan open", () => {
  const ended = sub({ endDate: "2026-12-13" });
  assert.equal(subscriptionBlock(ended, TODAY, 0), "Ended.");
  assert.equal(subscriptionBlock(ended, TODAY, 2), null);
  assert.equal(memberDoorAccess([ended], [door("d1")], TODAY, 2).until, "2026-12-15");
});

test("access: a plan with a door list opens only those, in its own branch", () => {
  const a = memberDoorAccess([sub({ planDoorIds: ["d1"] })], [door("d1"), door("d2"), door("d3", { branchId: "b2" })], TODAY);
  assert.deepEqual(a.doorIds, ["d1"]);
  const none = memberDoorAccess([sub({ planDoorIds: ["d9"] })], [door("d1")], TODAY);
  assert.equal(none.allowed, false);
  assert.match(none.reason, /does not open/);
  assert.equal(memberDoorAccess([sub()], [door("d1", { isActive: false })], TODAY).allowed, false);
});

test("access: hours come from the plan, else the door; no hours on any plan means no limit", () => {
  assert.deepEqual(memberDoorAccess([sub({ planTimezoneSlot: 3 })], [door("d1", { timezoneSlot: 4 })], TODAY).timezoneSlots, [3]);
  assert.deepEqual(memberDoorAccess([sub()], [door("d1", { timezoneSlot: 4 })], TODAY).timezoneSlots, [4]);
  const two = memberDoorAccess([sub({ planTimezoneSlot: 3 }), sub({ planTimezoneSlot: 2 })], [door("d1")], TODAY);
  assert.deepEqual(two.timezoneSlots, [2, 3]);
  const open = memberDoorAccess([sub({ planTimezoneSlot: 3 }), sub()], [door("d1")], TODAY);
  assert.deepEqual(open.timezoneSlots, []);
});

test("access: one good plan is enough when another is unpaid", () => {
  const a = memberDoorAccess([sub({ paidCents: 0 }), sub({ planTimezoneSlot: 2 })], [door("d1")], TODAY);
  assert.equal(a.allowed, true);
  assert.deepEqual(a.timezoneSlots, [2]);
});

test("wire: unlock, clear, enroll, options", () => {
  assert.deepEqual([...unlockPayload(5)], [5, 0, 0, 0]);
  assert.throws(() => unlockPayload(0), RangeError);
  assert.throws(() => unlockPayload(256), RangeError);
  assert.deepEqual([...clearDataPayload(1)], [1]);
  assert.equal(clearDataPayload().length, 0);
  const e = enrollPayload("1001", 6);
  assert.equal(e.length, 26);
  assert.equal(new TextDecoder().decode(e.subarray(0, 4)), "1001");
  assert.equal(e[24], 6);
  assert.equal(e[25], 1);
  assert.throws(() => enrollPayload("10 01", 1), RangeError);
  assert.throws(() => enrollPayload("1001", 10), RangeError);
  assert.deepEqual([...optionRequest("~SerialNumber")].slice(-2), [114, 0]);
  assert.equal(parseOptionReply("~SerialNumber", new TextEncoder().encode("~SerialNumber=ABC123\0")), "ABC123");
  assert.equal(parseOptionReply("~SerialNumber", new TextEncoder().encode("other=1\0")), null);
});

test("wire: time zone entries", () => {
  const p = timezonePayload(2, [day(1, "06:30", "22:15")]);
  assert.equal(p.length, 32);
  assert.deepEqual([...p.subarray(0, 4)], [2, 0, 0, 0]);
  assert.deepEqual([...p.subarray(4, 8)], [23, 59, 0, 0]); // Sunday closed
  assert.deepEqual([...p.subarray(8, 12)], [6, 30, 22, 15]); // Monday
  assert.throws(() => timezonePayload(1, []), RangeError);
});

test("wire: user record access fields keep the rest of the record", () => {
  const base = new Uint8Array(72);
  base[2] = 14;
  base[11] = 65;
  const off = withUserAccess(base, { disabled: true, timezoneSlots: [3, 4] });
  assert.equal(off[2], 15);
  assert.equal(off[11], 65);
  assert.deepEqual(readUserAccess(off), { disabled: true, timezoneSlots: [3, 4] });
  const on = withUserAccess(off, { disabled: false, timezoneSlots: [] });
  assert.equal(on[2], 14);
  assert.deepEqual(readUserAccess(on), { disabled: false, timezoneSlots: [] });
  assert.equal(base[2], 14); // the input is not changed
  assert.throws(() => withUserAccess(new Uint8Array(10), { disabled: false, timezoneSlots: [] }), RangeError);
  assert.throws(() => withUserAccess(base, { disabled: false, timezoneSlots: [1, 2, 3, 4] }), RangeError);
});

test("wire: free sizes", () => {
  const r = new Uint8Array(92);
  const v = new DataView(r.buffer);
  v.setUint32(16, 12, true);
  v.setUint32(32, 3400, true);
  v.setUint32(60, 3000, true);
  const c = parseFreeSizes(r);
  assert.equal(c.users, 12);
  assert.equal(c.attendance, 3400);
  assert.equal(c.userCapacity, 3000);
  assert.throws(() => parseFreeSizes(new Uint8Array(10)), RangeError);
});
