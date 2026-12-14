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
