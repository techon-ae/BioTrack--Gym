import { test, before } from "node:test";
import assert from "node:assert/strict";
import { api, setup, makeMember, message, rows, uniq } from "./helpers.mjs";

let ctx;
before(async () => {
  ctx = await setup();
});

async function product(extra = {}) {
  const body = { name: "Item " + uniq(), sku: "SK" + uniq(), salePrice: "2.50", trackStock: true, minStock: "5", ...extra };
  const r = await api(ctx.admin, "POST", "/api/products", body);
  assert.equal(r.status, 201, message(r));
  return { id: r.data.id, name: body.name, sku: body.sku };
}
async function onHand(p) {
  const r = await api(ctx.admin, "GET", "/api/products?search=" + encodeURIComponent(p.name) + "&pageSize=50");
  return Number(rows(r.data).find((x) => x.id === p.id).onHand);
}
const stock = (p, qty, extra = {}) =>
  api(ctx.admin, "POST", "/api/stock-invoices", {
    kind: "OPENING_STOCK",
    branchId: ctx.branchId,
    invoiceDate: "2026-12-15",
    post: true,
    lines: [{ productId: p.id, quantity: String(qty), unitPrice: "1.00" }],
    ...extra,
  });
const sale = (lines, extra = {}) => api(ctx.admin, "POST", "/api/sales", { branchId: ctx.branchId, lines, payments: [{ paymentMethodId: ctx.cashId, amount: "2.50" }], ...extra });

test("products: duplicates and bad money are refused", async () => {
  const p = await product();
  assert.equal((await api(ctx.admin, "POST", "/api/products", { name: "Other " + uniq(), sku: p.sku, salePrice: "1.00" })).status >= 400, true, "duplicate SKU");
  assert.equal((await api(ctx.admin, "POST", "/api/products", { name: "x", sku: "SK" + uniq(), salePrice: "-1" })).status, 400);
  assert.equal((await api(ctx.admin, "POST", "/api/products", { name: "x", sku: "SK" + uniq(), salePrice: "1.999" })).status, 400);
  assert.equal((await api(ctx.admin, "POST", "/api/products", { name: "x", sku: "", salePrice: "1.00" })).status, 400, "blank SKU");
});

test("picture upload is checked by content and size", async () => {
  const p = await product();
  const send = (bytes, type) => {
    const f = new FormData();
    f.append("image", new Blob([bytes], { type }), "p");
    return api(ctx.admin, "POST", `/api/products/${p.id}/image`, f, { raw: true });
  };
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  assert.equal((await send("<html>", "image/png")).status, 400, "HTML disguised as PNG");
  assert.equal((await send(Buffer.concat([png, Buffer.alloc(1_200_000)]), "image/png")).status >= 400, true, "over 1 MB");
  assert.equal((await send(png, "image/png")).status < 300, true);
});

test("stock: draft changes nothing, post adds once, void reverses once", async () => {
  const p = await product();
  const draft = await stock(p, 10, { post: false });
  assert.equal(draft.status, 201, message(draft));
  assert.equal(await onHand(p), 0);
  assert.equal((await api(ctx.admin, "POST", `/api/stock-invoices/${draft.data.id}/post`, {})).status < 300, true);
  assert.equal(await onHand(p), 10);
  assert.equal((await api(ctx.admin, "POST", `/api/stock-invoices/${draft.data.id}/post`, {})).status >= 400, true, "second post refused");
  assert.equal(await onHand(p), 10);
  assert.equal((await api(ctx.admin, "DELETE", "/api/stock-invoices/" + draft.data.id)).status >= 400, true, "a posted invoice cannot be deleted");
  const supplier = await api(ctx.admin, "POST", "/api/suppliers", { name: "Supplier " + uniq() });
  assert.equal(supplier.status, 201, message(supplier));
  const purchase = await api(ctx.admin, "POST", "/api/stock-invoices", { kind: "PURCHASE", supplierId: supplier.data.id, branchId: ctx.branchId, invoiceDate: "2026-12-15", post: true, lines: [{ productId: p.id, quantity: "20", unitPrice: "1.20" }] });
  assert.equal(await onHand(p), 30);
  assert.equal((await api(ctx.admin, "POST", `/api/stock-invoices/${purchase.data.id}/void`, { reason: "test" })).status < 300, true);
  assert.equal(await onHand(p), 10);
  assert.equal((await api(ctx.admin, "POST", `/api/stock-invoices/${purchase.data.id}/void`, { reason: "again" })).status >= 400, true);
  assert.equal(await onHand(p), 10);
  assert.equal((await api(ctx.admin, "POST", `/api/stock-invoices/${purchase.data.id}/post`, {})).status >= 400, true, "a voided invoice never posts again");
});

test("stock invoice input is validated", async () => {
  const p = await product();
  const inv = (o) => api(ctx.admin, "POST", "/api/stock-invoices", { kind: "OPENING_STOCK", branchId: ctx.branchId, invoiceDate: "2026-12-15", lines: [{ productId: p.id, quantity: "1", unitPrice: "1" }], ...o });
  assert.equal((await inv({ lines: [] })).status, 400);
  assert.equal((await inv({ lines: [{ productId: p.id, quantity: "0", unitPrice: "1" }] })).status, 400);
  assert.equal((await inv({ lines: [{ productId: p.id, quantity: "-3", unitPrice: "1" }] })).status, 400);
  assert.equal((await inv({ kind: "SALE" })).status, 400);
  assert.equal((await inv({ invoiceDate: "2026-99-99" })).status, 400);
});

test("sale: walk-in pays in full, stock goes down, cancel puts it back once", async () => {
  const p = await product();
  await stock(p, 10);
  const s = await sale([{ productId: p.id, quantity: "2" }], { payments: [{ paymentMethodId: ctx.cashId, amount: "5.00" }] });
  assert.equal(s.status, 201, message(s));
  assert.equal(await onHand(p), 8);
  assert.equal((await api(ctx.admin, "GET", "/api/sales/" + s.data.id)).data.status, "PAID");
  assert.equal((await sale([{ productId: p.id, quantity: "2" }], { payments: [{ paymentMethodId: ctx.cashId, amount: "99.00" }] })).status, 400, "overpayment");
  assert.equal((await sale([{ productId: p.id, quantity: "1000" }], { payments: [] })).status >= 400, true, "more than the stock on hand");
  assert.equal(await onHand(p), 8);
  assert.equal((await api(ctx.admin, "POST", `/api/sales/${s.data.id}/cancel`, { reason: "t" })).status < 300, true);
  assert.equal(await onHand(p), 10);
  assert.equal((await api(ctx.admin, "POST", `/api/sales/${s.data.id}/cancel`, { reason: "t" })).status >= 400, true);
  assert.equal(await onHand(p), 10, "not added twice");
  assert.equal((await api(ctx.admin, "POST", `/api/sales/${s.data.id}/payments`, { paymentMethodId: ctx.cashId, amount: "1" })).status >= 400, true);
});

test("sale maths: tax is inside the price, exempt takes it out, discounts are bounded", async () => {
  const p = await product({ salePrice: "10.00", taxRate: "5" });
  await stock(p, 50);
  const line = [{ productId: p.id, quantity: "3" }];
  assert.equal((await sale(line, { payments: [{ paymentMethodId: ctx.cashId, amount: "30.00" }] })).status, 201, "3 x 10.00 = 30.00");
  assert.equal((await sale(line, { taxExempt: true, payments: [{ paymentMethodId: ctx.cashId, amount: "28.57" }] })).status, 201, "tax taken out: 28.57");
  assert.equal((await sale(line, { manualDiscount: { type: "PERCENT", value: "101" }, payments: [] })).status, 400);
  assert.equal((await sale(line, { manualDiscount: { type: "AMOUNT", value: "500" }, payments: [] })).status, 400);
});

test("charge to a member account, then take the rest of the money", async () => {
  const p = await product({ salePrice: "30.00" });
  await stock(p, 5);
  const m = await makeMember(ctx);
  const s = await sale([{ productId: p.id, quantity: "1" }], { memberId: m.id, payments: [{ paymentMethodId: ctx.cashId, amount: "29.99" }] });
  assert.equal(s.status, 201, message(s));
  assert.equal((await api(ctx.admin, "GET", "/api/sales/" + s.data.id)).data.status, "PARTIAL");
  assert.equal((await api(ctx.admin, "POST", `/api/sales/${s.data.id}/payments`, { paymentMethodId: ctx.cashId, amount: "0.01" })).status < 300, true);
  assert.equal((await api(ctx.admin, "GET", "/api/sales/" + s.data.id)).data.status, "PAID");
  assert.equal((await api(ctx.admin, "POST", `/api/sales/${s.data.id}/payments`, { paymentMethodId: ctx.cashId, amount: "1" })).status >= 400, true);
  const walkIn = await sale([{ productId: p.id, quantity: "1" }], { payments: [] });
  assert.equal(walkIn.status, 400, "a walk-in must pay in full");
});

test("the last unit sells only once when four sales race", async () => {
  const p = await product({ salePrice: "7.00" });
  await stock(p, 1);
  const race = await Promise.all([0, 1, 2, 3].map(() => sale([{ productId: p.id, quantity: "1" }], { payments: [{ paymentMethodId: ctx.cashId, amount: "7.00" }] })));
  assert.equal(race.filter((r) => r.status === 201).length, 1);
  assert.equal(await onHand(p), 0, "stock is never negative");
});

test("receipts are PDFs", async () => {
  const p = await product();
  await stock(p, 5);
  const s = await sale([{ productId: p.id, quantity: "1" }]);
  for (const size of ["small", "full"]) {
    const r = await api(ctx.admin, "GET", `/api/sales/${s.data.id}/receipt?size=${size}`);
    assert.equal(r.status, 200);
    assert.equal(r.data.slice(0, 4).toString(), "%PDF");
  }
});
