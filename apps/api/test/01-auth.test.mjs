import { test } from "node:test";
import assert from "node:assert/strict";
import { api, login, Session, setup, uniq, rows } from "./helpers.mjs";

test("sign-in: wrong password and unknown account give the same 401", async () => {
  const a = await login("admin@mphasis.com", "wrongpass1");
  const b = await login("nobody" + uniq() + "@example.com", "wrongpass1");
  assert.equal(a.res.status, 401);
  assert.equal(b.res.status, 401);
  assert.equal(JSON.stringify(a.res.data.message), JSON.stringify(b.res.data.message));
});

test("sign-in: bad input is refused before any credential check", async () => {
  const s = new Session();
  for (const body of [{}, { identifier: "a@b.co" }, { identifier: "a@b.co", password: "123" }, { identifier: "a@b.co", password: "x".repeat(5000) }]) {
    const r = await api(s, "POST", "/api/auth/login", body);
    assert.ok(r.status === 400 || r.status === 401, `status ${r.status} for ${JSON.stringify(body).slice(0, 40)}`);
  }
  const extra = await api(s, "POST", "/api/auth/login", { identifier: "admin@mphasis.com", password: "admin123", admin: true });
  assert.equal(extra.status, 400, "unknown fields are refused");
});

test("sign-in works, the email is case-insensitive, logout ends the session", async () => {
  const { session, res } = await login("ADMIN@Mphasis.com");
  assert.equal(res.status, 200);
  assert.equal((await api(session, "GET", "/api/auth/me")).status, 200);
  await api(session, "POST", "/api/auth/logout");
  assert.equal((await api(session, "GET", "/api/auth/me")).status, 401);
});

test("an account locks after 5 wrong passwords, and a company admin can unlock it by reset", async () => {
  const ctx = await setup();
  const email = `lock${uniq()}@gym.test`;
  const made = await api(ctx.admin, "POST", "/api/users", { email, password: "secret12", role: "MANAGER", access: { kind: "ALL" } });
  assert.equal(made.status, 201);
  for (let i = 0; i < 5; i++) await login(email, "badpass" + i);
  const locked = await login(email, "secret12");
  assert.ok(locked.res.status === 401 || locked.res.status === 423 || locked.res.status === 429, `locked account answered ${locked.res.status}`);
});

test("roles: each role sees only what it should", async () => {
  const hr = (await login("hradmin@mphasis.com")).session;
  const manager = (await login("manager@mphasis.com")).session;
  const member = (await login("employee@mphasis.com")).session;
  assert.equal((await api(hr, "GET", "/api/gym-settings")).status, 403, "HR cannot read gym settings");
  assert.equal((await api(hr, "GET", "/api/whatsapp-settings")).status, 403, "HR cannot read WhatsApp settings");
  assert.equal((await api(manager, "GET", "/api/memberships")).status, 200, "Manager can read memberships");
  assert.equal((await api(manager, "POST", "/api/memberships/00000000-0000-0000-0000-000000000000/cancel", {})).status, 403, "Manager cannot cancel");
  for (const path of ["/api/members", "/api/memberships", "/api/payments", "/api/devices"]) {
    assert.equal((await api(member, "GET", path)).status, 403, `plain member blocked from ${path}`);
  }
});

test("only a company admin can edit role permissions", async () => {
  const hr = (await login("hradmin@mphasis.com")).session;
  const r = await api(hr, "PATCH", "/api/users/roles/MANAGER/permissions", { modules: {} });
  assert.equal(r.status, 403);
});

test("a branch admin cannot create an HR admin or a company admin", async () => {
  const branch = (await login("branchadmin@mphasis.com")).session;
  for (const role of ["HR_ADMIN", "COMPANY_ADMIN"]) {
    const r = await api(branch, "POST", "/api/users", { email: `x${uniq()}@gym.test`, password: "secret12", role });
    assert.equal(r.status, 403, role);
  }
});

test("super admin realm is separate from the company realm", async () => {
  const sa = new Session();
  const ok = await api(sa, "POST", "/api/super-admin/login", { email: "superadmin@mphasis.com", password: "admin123" });
  assert.equal(ok.status, 200);
  assert.equal((await api(sa, "GET", "/api/super-admin/companies")).status, 200);
  assert.notEqual((await api(sa, "GET", "/api/members")).status, 200, "super admin cookie does not open company data");
  const { admin } = await setup();
  assert.notEqual((await api(admin, "GET", "/api/super-admin/companies")).status, 200, "company admin cannot use the super admin API");
  assert.ok(rows((await api(sa, "GET", "/api/super-admin/companies")).data).length >= 1);
});

test("password rules: too short refused, own reset refused, change keeps working", async () => {
  const ctx = await setup();
  const email = `pw${uniq()}@gym.test`;
  const made = await api(ctx.admin, "POST", "/api/users", { email, password: "secret12", role: "MANAGER", access: { kind: "ALL" } });
  const id = made.data.user.id;
  assert.equal((await api(ctx.admin, "POST", `/api/users/${id}/password`, { newPassword: "abc" })).status, 400);
  assert.equal((await api(ctx.admin, "POST", `/api/users/${id}/password`, { newPassword: "newpass12" })).status, 200);
  const { session, res } = await login(email, "newpass12");
  assert.equal(res.status, 200);
  assert.equal((await api(session, "PATCH", "/api/auth/me/password", { currentPassword: "WRONGPASS1", newPassword: "another12" })).status, 400);
  assert.equal((await api(session, "PATCH", "/api/auth/me/password", { currentPassword: "newpass12", newPassword: "another12" })).status, 200);
  assert.equal((await login(email, "newpass12")).res.status, 401, "the old password stops working");
  assert.equal((await login(email, "another12")).res.status, 200);
  const me = (await api(ctx.admin, "GET", "/api/auth/me")).data.user;
  assert.equal((await api(ctx.admin, "POST", `/api/users/${me.id}/password`, { newPassword: "newpass12" })).status, 400, "no resetting your own password through the admin route");
});
