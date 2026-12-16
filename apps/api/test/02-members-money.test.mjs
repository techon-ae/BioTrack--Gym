import { test, before } from "node:test";
import assert from "node:assert/strict";
import { api, setup, makeMember, makePlan, message, nextPin, uniq } from "./helpers.mjs";

let ctx;
before(async () => {
  ctx = await setup();
});

test("member form rules: required fields, User ID shape and duplicates", async () => {
  const base = { branchId: ctx.branchId, departmentId: ctx.departmentId };
  const code = () => "T" + uniq();
  assert.equal((await api(ctx.admin, "POST", "/api/members", { ...base, devicePin: nextPin(), memberCode: code(), firstName: "" })).status, 400);
  assert.equal((await api(ctx.admin, "POST", "/api/members", { ...base, memberCode: code(), firstName: "NoPin" })).status, 400);
  for (const pin of ["12 34", "a".repeat(21), "😀12"]) {
    assert.equal((await api(ctx.admin, "POST", "/api/members", { ...base, devicePin: pin, memberCode: code(), firstName: "Bad" })).status, 400, `User ID "${pin}"`);
  }
  const m = await makeMember(ctx);
  const dup = await api(ctx.admin, "POST", "/api/members", { ...base, devicePin: m.device_pin, memberCode: code(), firstName: "Dup" });
  assert.equal(dup.status, 409);
});

test("impossible calendar dates are refused with a clear 400, never a 500", async () => {
  const base = { branchId: ctx.branchId, departmentId: ctx.departmentId, devicePin: nextPin(), memberCode: "T" + uniq(), firstName: "Date" };
  for (const joinDate of ["2026-13-45", "2026-02-30", "2026-99-99", "yesterday"]) {
    const r = await api(ctx.admin, "POST", "/api/members", { ...base, devicePin: nextPin(), memberCode: "T" + uniq(), joinDate });
    assert.equal(r.status, 400, `joinDate ${joinDate} gave ${r.status}`);
  }
  const m = await makeMember(ctx);
  const plan = await makePlan(ctx);
  const sale = await api(ctx.admin, "POST", "/api/memberships", { memberId: m.id, planId: plan.id, startDate: "2026-02-30" });
  assert.equal(sale.status, 400);
  assert.equal((await api(ctx.admin, "GET", "/api/reports/daily?from=2028-02-29&to=2028-03-01")).status, 200, "a real leap day is accepted");
});

test("hostile text in names and search is stored and returned safely", async () => {
  const m = await makeMember(ctx, { firstName: "<script>alert(1)</script>", lastName: "O'Brien" });
  assert.equal(m.first_name, "<script>alert(1)</script>");
  for (const search of ["'; drop table members;--", "%", "_", "\\", "😀"]) {
    const r = await api(ctx.admin, "GET", "/api/members?search=" + encodeURIComponent(search));
    assert.equal(r.status, 200, `search ${search}`);
  }
  assert.equal((await api(ctx.admin, "GET", "/api/members?pageSize=100000")).status < 500, true);
});

test("plan rules: price, duration unit and permitted days are checked", async () => {
  const bad = (o) => api(ctx.admin, "POST", "/api/plans", { name: "Bad " + uniq(), durationValue: 1, durationUnit: "MONTH", price: "10", ...o });
  assert.equal((await bad({ price: "-5" })).status, 400);
  assert.equal((await bad({ price: "10.999" })).status, 400);
  assert.equal((await bad({ price: "abc" })).status, 400);
  assert.equal((await bad({ durationUnit: "FORTNIGHT" })).status, 400);
  assert.equal((await bad({ permittedDays: [9] })).status, 400);
});

test("selling a membership: dates, discount, invoice number", async () => {
  const m = await makeMember(ctx);
  const plan = await makePlan(ctx, { price: "300.00" });
  const sell = (o = {}) => api(ctx.admin, "POST", "/api/memberships", { memberId: m.id, planId: plan.id, startDate: "2030-01-15", ...o });
  const ok = await sell();
  assert.equal(ok.status, 201, message(ok));
  const detail = (await api(ctx.admin, "GET", "/api/memberships/" + ok.data.id)).data;
  assert.equal(detail.endDate, "2030-02-14", "one month from 15 Jan ends 14 Feb");
  assert.match(detail.invoiceNumber, /^MS-\d{6}$/);
  assert.equal((await sell({ price: "-1" })).status, 400);
  assert.equal((await sell({ extraDiscount: "9999" })).status, 400, "a discount bigger than the price");
  assert.equal((await sell({ payment: { paymentMethodId: ctx.cashId, amount: "9999" } })).status, 400, "paying more than the total at sale");
  const disc = await api(ctx.admin, "POST", "/api/discounts", { name: "Ten " + uniq(), type: "PERCENT", value: "10" });
  const ten = await sell({ discountId: disc.data.id, startDate: "2031-01-15" });
  assert.equal(String((await api(ctx.admin, "GET", "/api/memberships/" + ten.data.id)).data.totalAmount), "270.00");
  assert.equal((await api(ctx.admin, "POST", "/api/discounts", { name: "Over " + uniq(), type: "PERCENT", value: "150" })).status, 400);
});

test("payments: only valid money, never more than owed, and a race lets one through", async () => {
  const m = await makeMember(ctx);
  const plan = await makePlan(ctx, { price: "300.00" });
  const sale = await api(ctx.admin, "POST", "/api/memberships", { memberId: m.id, planId: plan.id, startDate: "2032-01-15" });
  const id = sale.data.id;
  const pay = (amount) => api(ctx.admin, "POST", `/api/memberships/${id}/payments`, { paymentMethodId: ctx.cashId, amount });
  for (const bad of ["0", "-5", "abc", "10.999", "1e3", "", " 5", "500"]) {
    assert.equal((await pay(bad)).status, 400, `amount "${bad}"`);
  }
  assert.equal((await pay("100.50")).status < 300, true);
  const race = await Promise.all(Array.from({ length: 6 }, () => pay("199.50")));
  assert.equal(race.filter((r) => r.status < 300).length, 1, "exactly one of six simultaneous full payments");
  const d = (await api(ctx.admin, "GET", "/api/memberships/" + id)).data;
  assert.equal(Number(d.paidAmount), Number(d.totalAmount), "paid in full, never over");
});

test("invoice numbers stay unique when sales happen at the same time", async () => {
  const m = await makeMember(ctx);
  const plan = await makePlan(ctx, { price: "50.00", durationValue: 7, durationUnit: "DAY" });
  const sales = await Promise.all(Array.from({ length: 8 }, (_, i) => api(ctx.admin, "POST", "/api/memberships", { memberId: m.id, planId: plan.id, startDate: `2033-0${1 + i}-01` })));
  assert.equal(sales.every((s) => s.status === 201), true);
  const numbers = [];
  for (const s of sales) numbers.push((await api(ctx.admin, "GET", "/api/memberships/" + s.data.id)).data.invoiceNumber);
  assert.equal(new Set(numbers).size, 8);
});

test("stop and activate respect the plan's stop days; cancel can give the money back", async () => {
  const m = await makeMember(ctx);
  const noStop = await makePlan(ctx, { maxStopDays: 0 });
  const s1 = await api(ctx.admin, "POST", "/api/memberships", { memberId: m.id, planId: noStop.id, startDate: "2034-01-01" });
  const stop = await api(ctx.admin, "POST", `/api/memberships/${s1.data.id}/stop`, {});
  assert.equal(stop.status, 400, "a plan with 0 stop days cannot be stopped");

  const plan = await makePlan(ctx, { price: "120.00" });
  const s2 = await api(ctx.admin, "POST", "/api/memberships", { memberId: m.id, planId: plan.id, startDate: "2035-01-01", payment: { paymentMethodId: ctx.cashId, amount: "120.00" } });
  const cancel = await api(ctx.admin, "POST", `/api/memberships/${s2.data.id}/cancel`, { reason: "test", refundPayments: true });
  assert.equal(cancel.status < 300, true, message(cancel));
  const d = (await api(ctx.admin, "GET", "/api/memberships/" + s2.data.id)).data;
  assert.equal(d.status, "CANCELLED");
  assert.equal(Number(d.paidAmount), 0, "the payments were voided");
  assert.equal((await api(ctx.admin, "POST", `/api/memberships/${s2.data.id}/payments`, { paymentMethodId: ctx.cashId, amount: "1" })).status >= 400, true, "no payment on a cancelled membership");
});

test("a member with history cannot be deleted (clear 409, not a crash)", async () => {
  const m = await makeMember(ctx);
  const plan = await makePlan(ctx);
  await api(ctx.admin, "POST", "/api/memberships", { memberId: m.id, planId: plan.id, startDate: "2036-01-01" });
  assert.equal((await api(ctx.admin, "DELETE", "/api/members/" + m.id)).status, 409);
  const clean = await makeMember(ctx);
  assert.equal((await api(ctx.admin, "DELETE", "/api/members/" + clean.id)).status < 300, true);
  assert.equal((await api(ctx.admin, "DELETE", "/api/members/" + clean.id)).status, 404);
});
