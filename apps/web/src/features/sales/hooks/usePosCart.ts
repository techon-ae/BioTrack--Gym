import { useMemo, useState } from "react";
import { saleAmounts, toCents, type OrderDiscount, type SaleAmounts } from "@biometric/shared";
import type { ProductItem } from "@/features/inventory/services/inventory.service";
import type { CreateSaleInput } from "../services/sales.service";

export interface CartLine {
  product: ProductItem;
  quantity: string;
  unitPrice: string;
  discount: string;
}

export interface DiscountChoice {
  /** NONE, a saved discount (PRESET) or a typed one (MANUAL). */
  kind: "NONE" | "PRESET" | "MANUAL";
  presetId: string;
  /** For a saved discount: its own type and value, for the preview. */
  presetType: "PERCENT" | "AMOUNT";
  presetValue: string;
  type: "PERCENT" | "AMOUNT";
  value: string;
}

export interface PaymentRow {
  key: number;
  methodId: string;
  amount: string;
}

const NO_DISCOUNT: DiscountChoice = { kind: "NONE", presetId: "", presetType: "PERCENT", presetValue: "0", type: "PERCENT", value: "" };
let rowKey = 0;
export const newPaymentRow = (methodId = "", amount = ""): PaymentRow => ({ key: ++rowKey, methodId, amount });

const money = /^\d+(\.\d{1,2})?$/;
const qty = /^\d{1,9}(\.\d{1,3})?$/;

/** The cart of the POS: items, discount, tax, payments, and the amounts the server will work out too. */
export function usePosCart(pricesIncludeTax: boolean) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState<DiscountChoice>(NO_DISCOUNT);
  const [taxExempt, setTaxExempt] = useState(false);
  const [notes, setNotes] = useState("");
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [charge, setCharge] = useState(false);

  const add = (product: ProductItem) =>
    setLines((ls) => {
      const at = ls.findIndex((l) => l.product.id === product.id);
      if (at >= 0) return ls.map((l, i) => (i === at ? { ...l, quantity: String(Number(l.quantity) + 1) } : l));
      return [...ls, { product, quantity: "1", unitPrice: product.salePrice, discount: "" }];
    });
  const change = (id: string, patch: Partial<Omit<CartLine, "product">>) => setLines((ls) => ls.map((l) => (l.product.id === id ? { ...l, ...patch } : l)));
  const remove = (id: string) => setLines((ls) => ls.filter((l) => l.product.id !== id));
  const clear = () => {
    setLines([]);
    setDiscount(NO_DISCOUNT);
    setTaxExempt(false);
    setNotes("");
    setPayments([]);
    setCharge(false);
  };

  const orderDiscount: OrderDiscount | null =
    discount.kind === "PRESET" ? { type: discount.presetType, value: discount.presetValue } : discount.kind === "MANUAL" && money.test(discount.value) ? { type: discount.type, value: discount.value } : null;

  /** The amounts, or why they cannot be worked out yet. */
  const result = useMemo<{ amounts: SaleAmounts | null; problem: string | null }>(() => {
    if (lines.length === 0) return { amounts: null, problem: null };
    for (const l of lines) {
      if (!qty.test(l.quantity) || Number(l.quantity) <= 0) return { amounts: null, problem: `Enter a quantity for ${l.product.name}.` };
      if (!money.test(l.unitPrice)) return { amounts: null, problem: `Enter a price for ${l.product.name}.` };
      if (l.discount && !money.test(l.discount)) return { amounts: null, problem: `Enter the discount of ${l.product.name} as an amount.` };
    }
    try {
      return {
        amounts: saleAmounts(
          lines.map((l) => ({ quantity: l.quantity, unitPrice: l.unitPrice, discount: l.discount || 0, taxRate: l.product.taxRate })),
          { orderDiscount, taxExempt, pricesIncludeTax }
        ),
        problem: null,
      };
    } catch (err) {
      return { amounts: null, problem: err instanceof RangeError ? err.message : "Check the amounts." };
    }
    // orderDiscount is derived from `discount`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, discount, taxExempt, pricesIncludeTax]);

  const paidCents = payments.reduce((s, p) => s + (money.test(p.amount) ? toCents(p.amount) : 0), 0);

  /** The request body for a sale at `branchId`. */
  const toInput = (branchId: string, memberId: string | null): CreateSaleInput => ({
    branchId,
    memberId,
    lines: lines.map((l) => ({
      productId: l.product.id,
      quantity: l.quantity,
      unitPrice: l.unitPrice !== l.product.salePrice ? l.unitPrice : undefined,
      discount: l.discount || undefined,
    })),
    discountId: discount.kind === "PRESET" ? discount.presetId : null,
    manualDiscount: discount.kind === "MANUAL" && orderDiscount ? { type: discount.type, value: discount.value } : undefined,
    taxExempt,
    notes: notes.trim() || null,
    payments: charge ? [] : payments.filter((p) => money.test(p.amount) && toCents(p.amount) > 0).map((p) => ({ paymentMethodId: p.methodId, amount: p.amount })),
  });

  return {
    lines, add, change, remove, clear,
    discount, setDiscount, taxExempt, setTaxExempt, notes, setNotes,
    payments, setPayments, charge, setCharge, paidCents,
    amounts: result.amounts, problem: result.problem, toInput,
  };
}

export type PosCart = ReturnType<typeof usePosCart>;
