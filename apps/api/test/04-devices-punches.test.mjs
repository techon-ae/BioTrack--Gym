import { test, before } from "node:test";
import assert from "node:assert/strict";
import { api, BASE, setup, makeMember, message, uniq, nextPin } from "./helpers.mjs";

let ctx;
before(async () => {
  ctx = await setup();
});

const today = () => new Date().toISOString().slice(0, 10);

async function device(extra = {}) {
  const serial = "T" + uniq().toUpperCase() + uniq().toUpperCase();
  const r = await api(ctx.admin, "POST", "/api/devices", { name: "Dev " + uniq(), serialNumber: serial, branchId: ctx.branchId, deviceType: "ATTENDANCE", connectionMode: "PUSH", brand: "ZKTECO", ...extra });
  assert.equal(r.status, 201, message(r));
  const d = r.data.device || r.data;
  return { id: d.id, serial, secret: r.data.secret || d.secret };
}

test("device form: duplicate serial and name are refused, bad values too", async () => {
  const d = await device();
  const again = (o) => api(ctx.admin, "POST", "/api/devices", { name: "Dev " + uniq(), serialNumber: "T" + uniq() + uniq(), branchId: ctx.branchId, deviceType: "ATTENDANCE", connectionMode: "PUSH", ...o });
  assert.equal((await again({ serialNumber: d.serial })).status, 409);
  assert.equal((await again({ serialNumber: "" })).status, 400);
  assert.equal((await again({ deviceType: "TOASTER" })).status, 400);
  assert.equal((await again({ ipAddress: "999.1.1.1" })).status, 400);
});

test("generic JSON punches: stored once, unmatched kept, bad times and secrets refused", async () => {
  const d = await device();
  const push = (o = {}) => api(null, "POST", "/api/device/punches", { serialNumber: d.serial, secret: d.secret, punches: [{ pin: "70001", time: today() + "T10:00:00", verifyMode: "FINGERPRINT" }], ...o });
  assert.equal((await push()).status < 300, true);
  assert.equal((await push()).status < 300, true, "the same punch again is not an error");
  assert.equal((await push({ secret: "wrong" })).status, 401);
  assert.equal((await push({ serialNumber: "NOSUCH" + uniq() })).status >= 400, true);
  assert.equal((await push({ punches: [] })).status, 400);
  for (const time of ["2001-01-01T10:00:00", "2099-01-01T10:00:00", today() + "T25:61:00", "yesterday"]) {
    const r = await push({ punches: [{ pin: "70001", time }] });
    assert.equal(r.status >= 400 || JSON.stringify(r.data).includes("reject"), true, `time ${time}`);
  }
  assert.equal((await push({ punches: [{ pin: "70001", time: today() + "T11:00:00", verifyMode: "TELEPATHY" }] })).status, 400);
  assert.equal((await push({ punches: [{ pin: "", time: today() + "T11:00:00" }] })).status, 400);
  assert.equal((await push({ extra: 1 })).status, 400, "unknown fields are refused");
  assert.equal((await push({ punches: [{ pin: "99999" + uniq(), time: today() + "T11:05:00" }] })).status < 300, true, "an unknown PIN is kept unmatched");
});

test("a removed device is refused, and registering its serial again restores it", async () => {
  const d = await device();
  assert.equal((await api(ctx.admin, "DELETE", "/api/devices/" + d.id)).status < 300, true);
  const push = await api(null, "POST", "/api/device/punches", { serialNumber: d.serial, secret: d.secret, punches: [{ pin: "70002", time: today() + "T10:00:00" }] });
  assert.equal(push.status >= 400, true);
  const again = await api(ctx.admin, "POST", "/api/devices", { name: "Back " + uniq(), serialNumber: d.serial, branchId: ctx.branchId, deviceType: "ATTENDANCE", connectionMode: "PUSH" });
  assert.equal(again.status < 300, true, message(again));
  assert.match(JSON.stringify(again.data), /restored/);
});

async function adms(serial, body) {
  const res = await fetch(`${BASE}/iclock/cdata?SN=${serial}&table=ATTLOG&Stamp=1`, { method: "POST", headers: { "content-type": "text/plain" }, body });
  return { status: res.status, text: await res.text() };
}

test("ADMS terminal: scans are stored, codes 1 and 15 become fingerprint and face, junk is ignored", async () => {
  const d = await device();
  const pin = nextPin();
  const day = today();
  assert.equal((await fetch(`${BASE}/iclock/cdata?SN=${d.serial}&options=all`)).status, 200);
  assert.match((await adms(d.serial, `${pin}\t${day} 09:00:00\t0\t1\t\t0\t0\n`)).text, /OK: 1/);
  assert.match((await adms(d.serial, `${pin}\t${day} 09:10:00\t0\t15\t\t0\t0\n`)).text, /OK: 1/);
  for (const junk of ["garbage with no tabs\n\n\t\t\n", "", `${pin}\tnot-a-time\t0\t1\n`]) {
    assert.notEqual((await adms(d.serial, junk)).status, 500);
  }
  assert.notEqual((await adms("NOSUCH" + uniq(), `${pin}\t${day} 09:00:00\t0\t1\n`)).status, 500);
  const log = await api(ctx.admin, "GET", `/api/punches?search=${pin}&pageSize=10`);
  const modes = (log.data.items || []).map((p) => p.verifyMode).sort();
  assert.deepEqual(modes, ["FACE", "FINGERPRINT"]);
});

test("device commands: only confirmed ones go to push terminals", async () => {
  const d = await device();
  await fetch(`${BASE}/iclock/cdata?SN=${d.serial}&options=all`); // the terminal's first call tells the server what it is
  const cmd = (b) => api(ctx.admin, "POST", `/api/devices/${d.id}/commands`, b);
  assert.equal((await cmd({ kind: "INFO" })).status < 300, true);
  assert.equal((await cmd({ kind: "REBOOT" })).status >= 400, true);
  assert.equal((await cmd({ kind: "OPEN_DOOR" })).status >= 400, true);
  assert.equal((await cmd({ kind: "CLEAR_ALL" })).status, 400, "erasing needs confirm");
  assert.equal((await cmd({ kind: "CUSTOM" })).status, 400, "a custom command needs a line");
  assert.equal((await cmd({ kind: "FLY" })).status, 400);
  const served = await fetch(`${BASE}/iclock/getrequest?SN=${d.serial}`).then((r) => r.text());
  assert.match(served, /C:\d+:/, "the queued INFO command is served to the terminal");
});

test("access hours, doors and plans that use them cannot be deleted", async () => {
  const d = await device();
  const area = await api(ctx.admin, "POST", "/api/areas", { branchId: ctx.branchId, name: "Area " + uniq() });
  assert.equal(area.status, 201);
  const hours = await api(ctx.admin, "POST", "/api/access-timezones", { name: "Hours " + uniq(), windows: [{ day: 1, from: "06:00", to: "22:00" }] });
  assert.equal(hours.status, 201, message(hours));
  assert.equal((await api(ctx.admin, "POST", "/api/access-timezones", { name: "Bad " + uniq(), windows: [{ day: 1, from: "22:00", to: "06:00" }] })).status, 400);
  assert.equal((await api(ctx.admin, "POST", "/api/access-timezones", { name: "Bad " + uniq(), windows: [{ day: 9, from: "06:00", to: "22:00" }] })).status, 400);
  const door = await api(ctx.admin, "POST", "/api/doors", { branchId: ctx.branchId, name: "Door " + uniq(), deviceId: d.id, doorNo: 1, areaId: area.data.id, antiPassback: "NONE", accessTimezoneId: hours.data.id });
  assert.equal(door.status, 201, message(door));
  assert.equal((await api(ctx.admin, "POST", "/api/doors", { branchId: ctx.branchId, name: "Door " + uniq(), deviceId: d.id, doorNo: 1 })).status >= 400, true, "same door number on the same terminal");
  assert.equal((await api(ctx.admin, "POST", "/api/doors/" + door.data.id + "/open", {})).status >= 400, true, "a push terminal cannot open a door yet");
  const plan = await api(ctx.admin, "POST", "/api/plans", { name: "Door plan " + uniq(), durationValue: 1, durationUnit: "MONTH", price: "100.00", doorIds: [door.data.id], accessTimezoneId: hours.data.id });
  assert.equal(plan.status, 201, message(plan));
  assert.equal((await api(ctx.admin, "DELETE", "/api/doors/" + door.data.id)).status, 409);
  assert.equal((await api(ctx.admin, "DELETE", "/api/access-timezones/" + hours.data.id)).status, 409);
});

test("manual entrance and the Person Log", async () => {
  const m = await makeMember(ctx);
  const first = await api(ctx.admin, "POST", "/api/punches/manual", { memberId: m.id });
  assert.equal(first.status < 300, true, message(first));
  assert.equal((await api(ctx.admin, "POST", "/api/punches/manual", { memberId: m.id })).status >= 400, true, "twice within a minute");
  assert.equal((await api(ctx.admin, "POST", "/api/punches/manual", { memberId: m.id, punchedAt: "2099-01-01T00:00:00Z" })).status, 400);
  assert.equal((await api(ctx.admin, "POST", "/api/punches/manual", { memberId: "00000000-0000-0000-0000-000000000000" })).status >= 400, true);
  const log = await api(ctx.admin, "GET", `/api/punches?search=${m.device_pin}&pageSize=5`);
  assert.equal(log.status, 200);
  assert.equal((await api(ctx.admin, "GET", "/api/punches?verifyMode=NOPE")).status, 400);
  assert.notEqual((await api(ctx.admin, "GET", "/api/punches?fromDay=2026-12-16&toDay=2026-12-01")).status, 500);
});
