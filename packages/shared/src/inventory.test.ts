import { test } from "node:test";
import assert from "node:assert/strict";
import { invoiceAmounts, invoiceNumber, isLowStock, lineAmounts, quantityText } from "./inventory.ts";

test("line: tax after discount, in cents", () => {
  assert.deepEqual(lineAmounts({ quantity: "3", unitPrice: "10.50", discount: "1.50", taxRate: "5" }), {
    grossCents: 3150,
    discountCents: 150,
    taxCents: 150,
    totalCents: 3150,
  });
});

test("line: fractional quantity rounds to the cent", () => {
  assert.equal(lineAmounts({ quantity: "1.333", unitPrice: "3" }).grossCents, 400);
});

test("line: discount over the amount is refused", () => {
  assert.throws(() => lineAmounts({ quantity: 1, unitPrice: 5, discount: 6 }), RangeError);
});

test("invoice totals are the sums of lines", () => {
  const a = invoiceAmounts([
    { quantity: 2, unitPrice: 170, taxRate: 5 },
    { quantity: 48, unitPrice: 1, taxRate: 5, discount: 8 },
  ]);
  assert.equal(a.subtotalCents, 38800);
  assert.equal(a.discountCents, 800);
  assert.equal(a.taxCents, 1700 + 200);
  assert.equal(a.totalCents, 38800 - 800 + 1900);
});

test("numbers and low stock", () => {
  assert.equal(invoiceNumber("PURCHASE", 12), "PUR-000012");
  assert.equal(invoiceNumber("OPENING_STOCK", 1), "OB-000001");
  assert.equal(isLowStock({ trackStock: true, minStock: "5", onHand: "5.000" }), true);
  assert.equal(isLowStock({ trackStock: true, minStock: "5", onHand: "6" }), false);
  assert.equal(isLowStock({ trackStock: false, minStock: "5", onHand: "0" }), false);
  assert.equal(isLowStock({ trackStock: true, minStock: null, onHand: "0" }), false);
  assert.equal(quantityText("12.500"), "12.5");
});

import { salePayStatus, saleAmounts } from "./inventory.ts";

test("sale: tax added on top, line and order discount", () => {
  const a = saleAmounts(
    [
      { quantity: 2, unitPrice: "10.00", taxRate: 5 },
      { quantity: 1, unitPrice: "30.00", taxRate: 5, discount: "5.00" },
    ],
    { orderDiscount: { type: "PERCENT", value: 10 }, pricesIncludeTax: false }
  );
  assert.equal(a.subtotalCents, 5000);
  assert.equal(a.orderDiscountCents, 450); // 10% of (2000 + 2500)
  assert.equal(a.discountCents, 500 + 450);
  assert.equal(a.taxCents, 90 + 113); // line 1: 5% of 1800; line 2: 5% of 2250, rounded
  assert.equal(a.totalCents, 5000 - 950 + 203);
});

test("sale: prices include tax, and tax exempt takes it out", () => {
  const inc = saleAmounts([{ quantity: 1, unitPrice: "105.00", taxRate: 5 }], { pricesIncludeTax: true });
  assert.equal(inc.totalCents, 10500);
  assert.equal(inc.taxCents, 500);
  const ex = saleAmounts([{ quantity: 1, unitPrice: "105.00", taxRate: 5 }], { pricesIncludeTax: true, taxExempt: true });
  assert.equal(ex.totalCents, 10000);
  assert.equal(ex.taxCents, 0);
  const exAdded = saleAmounts([{ quantity: 1, unitPrice: "100.00", taxRate: 5 }], { pricesIncludeTax: false, taxExempt: true });
  assert.equal(exAdded.totalCents, 10000);
});

test("sale: amount discount shares add up and cannot exceed the sale", () => {
  const a = saleAmounts(
    [
      { quantity: 1, unitPrice: "10.00" },
      { quantity: 1, unitPrice: "10.00" },
      { quantity: 1, unitPrice: "10.00" },
    ],
    { orderDiscount: { type: "AMOUNT", value: "1.00" }, pricesIncludeTax: false }
  );
  assert.equal(a.discountCents, 100);
  assert.equal(a.lines.reduce((s, l) => s + l.discountCents, 0), 100);
  assert.equal(a.totalCents, 2900);
  assert.throws(() => saleAmounts([{ quantity: 1, unitPrice: 5 }], { orderDiscount: { type: "AMOUNT", value: 6 }, pricesIncludeTax: false }), RangeError);
  assert.throws(() => saleAmounts([{ quantity: 1, unitPrice: 5 }], { orderDiscount: { type: "PERCENT", value: 101 }, pricesIncludeTax: false }), RangeError);
  assert.throws(() => saleAmounts([{ quantity: 1, unitPrice: 5, discount: 6 }], { pricesIncludeTax: false }), RangeError);
});

test("sale: pay status", () => {
  assert.equal(salePayStatus(1000, 1000), "PAID");
  assert.equal(salePayStatus(1000, 400), "PARTIAL");
  assert.equal(salePayStatus(1000, 0), "UNPAID");
  assert.equal(salePayStatus(0, 0), "PAID");
});
