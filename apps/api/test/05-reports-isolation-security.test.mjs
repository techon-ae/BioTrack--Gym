import { test, before } from "node:test";
import assert from "node:assert/strict";
import { api, BASE, login, Session, setup, makeMember, makePlan, message, rows, uniq, nextPin } from "./helpers.mjs";

let ctx;
before(async () => {
  ctx = await setup();
});

const KINDS = ["transaction", "active_subscriptions", "new_subscriptions", "expired_subscriptions", "new_clients", "old_renewing_clients", "new_renewing_clients", "non_renewing_clients", "trainer_sessions", "daily", "billing", "person_balance", "product_sales"];

test("every report loads and its limits are enforced", async () => {
  const q = "from=2026-12-01&to=2026-12-16";
  for (const k of KINDS) assert.equal((await api(ctx.admin, "GET", `/api/reports/${k}?${q}`)).status, 200, k);
  assert.ok([400, 404].includes((await api(ctx.admin, "GET", `/api/reports/nosuch?${q}`)).status));
  assert.equal((await api(ctx.admin, "GET", "/api/reports/daily?from=2026-01-01&to=2026-12-16")).status, 400, "more than 93 days");
  assert.equal((await api(ctx.admin, "GET", "/api/reports/daily?from=2026-12-16&to=2026-12-01")).status, 400, "end before start");
  assert.equal((await api(ctx.admin, "GET", "/api/reports/daily?from=bad&to=2026-12-01")).status, 400);
  assert.equal((await api(ctx.admin, "GET", `/api/reports/transaction?${q}&search=${encodeURIComponent("'; drop table punches;--")}`)).status, 200);
});

test("reports export as CSV, Excel and PDF; spreadsheet formulas are neutralised", async () => {
  const q = "from=2026-12-01&to=2026-12-16";
  for (const f of ["csv", "xlsx", "pdf"]) {
    const r = await api(ctx.admin, "GET", `/api/reports/billing/export?${q}&format=${f}`);
    assert.equal(r.status, 200, f);
  }
  assert.equal((await api(ctx.admin, "GET", `/api/reports/billing/export?${q}&format=exe`)).status, 400);
  const m = await makeMember(ctx, { firstName: '=HYPERLINK("http://evil")', lastName: "+cmd" });
  const plan = await makePlan(ctx);
  const today = new Date().toISOString().slice(0, 10);
  await api(ctx.admin, "POST", "/api/memberships", { memberId: m.id, planId: plan.id, startDate: today });
  const csv = (await api(ctx.admin, "GET", `/api/reports/active_subscriptions/export?from=${today}&to=${today}&format=csv`)).data.toString();
  const line = csv.split("\n").find((l) => l.includes("HYPERLINK"));
  assert.ok(line, "the row is in the file");
  assert.doesNotMatch(line, /(^|,)"?=HYPERLINK/, "a cell must not start with =");
});

test("dashboard figures answer for every period and refuse bad ones", async () => {
  for (const p of ["today", "month", "year"]) assert.equal((await api(ctx.admin, "GET", `/api/dashboard/gym?period=${p}`)).status, 200, p);
  assert.equal((await api(ctx.admin, "GET", "/api/dashboard/gym?period=custom&from=2026-12-01&to=2026-12-16")).status, 200);
  assert.equal((await api(ctx.admin, "GET", "/api/dashboard/gym?period=custom")).status, 400);
  assert.equal((await api(ctx.admin, "GET", "/api/dashboard/gym?period=decade")).status, 400);
});

test("settings: rules are validated; the WhatsApp key is sealed and never returned", async () => {
  const gs = (await api(ctx.admin, "GET", "/api/gym-settings")).data;
  assert.equal((await api(ctx.admin, "PUT", "/api/gym-settings", { ...gs, employeeEditDays: -1 })).status, 400);
  assert.equal((await api(ctx.admin, "PUT", "/api/gym-settings", { ...gs, memberCodePrefix: "THIS-PREFIX-IS-WAY-TOO-LONG" })).status, 400);
  const wa = (await api(ctx.admin, "GET", "/api/whatsapp-settings")).data;
  delete wa.hasApiKey;
  for (const patch of [{ reminderTemplate: "Hello ~Nope~" }, { remindDays: [] }, { remindTime: "25:00" }, { countryCode: "abc" }, { apiUrl: "javascript:alert(1)" }]) {
    assert.equal((await api(ctx.admin, "PUT", "/api/whatsapp-settings", { ...wa, ...patch })).status, 400, JSON.stringify(patch));
  }
  const saved = await api(ctx.admin, "PUT", "/api/whatsapp-settings", { ...wa, apiUrl: "http://127.0.0.1:9/x", apiKey: "demo-test-key", enabled: false });
  assert.equal(saved.status, 200, message(saved));
  const back = (await api(ctx.admin, "GET", "/api/whatsapp-settings")).data;
  assert.equal(back.hasApiKey, true);
  assert.equal(JSON.stringify(back).includes("demo-test-key"), false);
  await api(ctx.admin, "PUT", "/api/gym-settings", gs);
});

test("two companies never see each other's data", async () => {
  const sa = new Session();
  assert.equal((await api(sa, "POST", "/api/super-admin/login", { email: "superadmin@mphasis.com", password: "admin123" })).status, 200);
  const email = `owner${uniq()}@second.test`;
  const made = await api(sa, "POST", "/api/super-admin/companies", { name: "Second Gym " + uniq(), firstAdminEmail: email, firstAdminPassword: "secret12", defaultTimezone: "Asia/Dubai" });
  assert.equal(made.status, 201, message(made));
  const { session: other, res } = await login(email, "secret12");
  assert.equal(res.status, 200);

  const mine = await makeMember(ctx);
  const plan = await makePlan(ctx);
  const sale = await api(ctx.admin, "POST", "/api/memberships", { memberId: mine.id, planId: plan.id, startDate: "2037-01-01" });
  for (const path of ["/api/members", "/api/memberships", "/api/payments", "/api/sales", "/api/products", "/api/punches", "/api/devices", "/api/plans", "/api/doors"]) {
    const r = await api(other, "GET", path);
    assert.ok(r.status === 403 || (r.status === 200 && rows(r.data).length === 0), `${path}: ${r.status} ${rows(r.data).length} rows`);
  }
  const probes = [
    ["GET", `/api/memberships/${sale.data.id}`],
    ["PUT", `/api/memberships/${sale.data.id}`, { startDate: "2037-01-01", endDate: "2037-02-01" }],
    ["POST", `/api/memberships/${sale.data.id}/cancel`, {}],
    ["POST", `/api/memberships/${sale.data.id}/payments`, { paymentMethodId: ctx.cashId, amount: "1" }],
    ["PATCH", `/api/members/${mine.id}`, { firstName: "Hacked" }],
    ["DELETE", `/api/members/${mine.id}`],
    ["GET", `/api/memberships/${sale.data.id}/invoice?size=full`],
  ];
  for (const [method, path, body] of probes) {
    const r = await api(other, method, path, body);
    assert.ok([400, 403, 404].includes(r.status), `${method} ${path} gave ${r.status}`);
  }
  const cross = await api(other, "POST", "/api/members", { branchId: ctx.branchId, departmentId: ctx.departmentId, devicePin: nextPin(), memberCode: "X" + uniq(), firstName: "Cross" });
  assert.ok(cross.status >= 400 && cross.status < 500, "cannot create in another company's branch");
  const after = (await api(ctx.admin, "GET", "/api/members/" + mine.id)).data;
  assert.notEqual(after.first_name ?? after.firstName, "Hacked");

  // Suspending a company stops its open sessions and its sign-in.
  const id = made.data.id || made.data.company?.id;
  assert.equal((await api(sa, "POST", `/api/super-admin/companies/${id}/suspend`, {})).status < 300, true);
  assert.ok([401, 403].includes((await api(other, "GET", "/api/members")).status));
  assert.ok([401, 403].includes((await login(email, "secret12")).res.status));
  assert.equal((await api(sa, "POST", `/api/super-admin/companies/${id}/reactivate`, {})).status < 300, true);
  assert.equal((await login(email, "secret12")).res.status, 200);
});

test("HTTP basics: cookie flags, no server banner, size limits, no path tricks", async () => {
  let r = await fetch(BASE + "/api/auth/me");
  assert.equal(r.headers.get("x-powered-by"), null);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  const lg = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: "admin@mphasis.com", password: "admin123" }) });
  const cookie = lg.headers.getSetCookie().join(" | ");
  assert.match(cookie, /httponly/i);
  assert.match(cookie, /samesite/i);
  r = await fetch(BASE + "/api/members", { headers: { origin: "https://evil.example" } });
  assert.notEqual(r.headers.get("access-control-allow-origin"), "https://evil.example");
  r = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: "a@b.co", password: "x".repeat(2_000_000) }) });
  assert.ok(r.status < 500);
  r = await fetch(BASE + "/api/nosuch");
  assert.equal(r.status, 404);
  r = await fetch(BASE + "/iclock/../api/members");
  assert.notEqual(r.status, 200);
});
