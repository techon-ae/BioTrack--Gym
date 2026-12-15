/**
 * Shop stock (BioTrack Gym phase 4): invoice line sums, invoice numbers and stock levels.
 * Money is worked out in cents (whole numbers) so sums never drift; quantities have at most
 * three decimals.
 */

export const STOCK_INVOICE_KINDS = ["PURCHASE", "OPENING_STOCK"] as const;
export type StockInvoiceKind = (typeof STOCK_INVOICE_KINDS)[number];

export const INVOICE_KIND_LABEL: Record<"SALE" | StockInvoiceKind, string> = {
  SALE: "Sale",
  PURCHASE: "Purchase",
  OPENING_STOCK: "Opening stock",
};

export const INVOICE_STATUSES = ["DRAFT", "POSTED", "VOID"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = { DRAFT: "Draft", POSTED: "Posted", VOID: "Void" };

const INVOICE_PREFIX: Record<"SALE" | StockInvoiceKind, string> = { SALE: "INV", PURCHASE: "PUR", OPENING_STOCK: "OB" };

/** "PUR-000012": the number of the nth invoice of a kind in a company. */
export const invoiceNumber = (kind: "SALE" | StockInvoiceKind, n: number) => `${INVOICE_PREFIX[kind]}-${String(n).padStart(6, "0")}`;

/** The prefix with its dash, to find the highest number used so far. */
export const invoicePrefix = (kind: "SALE" | StockInvoiceKind) => `${INVOICE_PREFIX[kind]}-`;

/** A quantity such as "12" or "1.5": above 0, at most three decimals. */
export const QUANTITY_PATTERN = /^\d{1,9}(\.\d{1,3})?$/;

export interface LineInput {
  quantity: string | number;
  /** Price (sale) or cost (purchase) of one unit. */
  unitPrice: string | number;
  /** Taken off the whole line. */
  discount?: string | number;
  /** Percent, 0 to 100. */
  taxRate?: string | number;
}

export interface LineAmounts {
  /** quantity x unit price */
  grossCents: number;
  discountCents: number;
  taxCents: number;
  /** gross - discount + tax */
  totalCents: number;
}

const cents = (amount: string | number) => Math.round(Number(amount) * 100);

/** One line: tax is charged on the amount after the discount. Throws if the discount is too big. */
export function lineAmounts(line: LineInput): LineAmounts {
  const grossCents = Math.round(Number(line.quantity) * cents(line.unitPrice));
  const discountCents = cents(line.discount ?? 0);
  if (discountCents > grossCents) throw new RangeError("A line discount is more than the line amount.");
  const taxCents = Math.round(((grossCents - discountCents) * Number(line.taxRate ?? 0)) / 100);
  return { grossCents, discountCents, taxCents, totalCents: grossCents - discountCents + taxCents };
}

export interface InvoiceAmounts {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  lines: LineAmounts[];
}

/** The invoice totals are the sums of its lines. */
export function invoiceAmounts(lines: LineInput[]): InvoiceAmounts {
  const each = lines.map(lineAmounts);
  const sum = (key: keyof LineAmounts) => each.reduce((s, l) => s + l[key], 0);
  return { subtotalCents: sum("grossCents"), discountCents: sum("discountCents"), taxCents: sum("taxCents"), totalCents: sum("totalCents"), lines: each };
}

/** Stock is low when the product is counted and on hand is at or below its minimum. */
export function isLowStock(p: { trackStock: boolean; minStock: string | number | null; onHand: string | number }): boolean {
  if (!p.trackStock || p.minStock === null || p.minStock === "") return false;
  return Number(p.onHand) <= Number(p.minStock);
}

/** "12", "1.5": a stored quantity (numeric with 3 decimals) without trailing zeros. */
export const quantityText = (q: string | number) => String(Number(q));

export const PRODUCT_IMAGE_MAX_BYTES = 1024 * 1024;

// ── Shop sales (point of sale) ────────────────────────────────────────

export type SalePayStatus = "PAID" | "PARTIAL" | "UNPAID";
export const SALE_PAY_STATUS_LABEL: Record<SalePayStatus, string> = { PAID: "Paid", PARTIAL: "Partly paid", UNPAID: "Unpaid" };

/** Paid, partly paid or unpaid, from the invoice total and what was received (in cents). A zero total counts as paid. */
export function salePayStatus(totalCents: number, paidCents: number): SalePayStatus {
  if (paidCents >= totalCents) return "PAID";
  return paidCents > 0 ? "PARTIAL" : "UNPAID";
}

export interface SaleLineInput {
  quantity: string | number;
  unitPrice: string | number;
  /** Taken off this line by hand. */
  discount?: string | number;
  /** Percent, 0 to 100. */
  taxRate?: string | number;
}

export interface OrderDiscount {
  type: "PERCENT" | "AMOUNT";
  value: string | number;
}

export interface SaleAmounts {
  /** Sum of quantity x price (before any discount). For a tax-exempt sale with prices that include tax, the tax is taken out first. */
  subtotalCents: number;
  /** Line discounts and the order discount together. */
  discountCents: number;
  /** The part of the discount that came from the order discount. */
  orderDiscountCents: number;
  /** Tax charged; when prices include tax, the tax inside the total. */
  taxCents: number;
  /** What the customer pays. */
  totalCents: number;
  lines: LineAmounts[];
}

const roundDiv = (n: number, d: number) => Math.round(n / d);

/**
 * A sale's amounts. Line discounts come off first, then the order discount (a percentage, or an
 * amount) is shared over the lines in proportion to what they are worth, so tax is worked out per
 * line on what is left. `pricesIncludeTax` says whether the prices already contain the tax. A
 * tax-exempt sale charges none (when prices include tax it is taken out of the price first).
 * Throws RangeError when a discount is more than there is to discount.
 */
export function saleAmounts(
  lines: readonly SaleLineInput[],
  opts: { orderDiscount?: OrderDiscount | null; taxExempt?: boolean; pricesIncludeTax: boolean }
): SaleAmounts {
  const exempt = opts.taxExempt === true;
  const included = opts.pricesIncludeTax;
  const rows = lines.map((l) => {
    const rate = Number(l.taxRate ?? 0);
    const price = cents(l.unitPrice);
    const grossCents = Math.round(Number(l.quantity) * price * (included && exempt ? 100 / (100 + rate) : 1));
    const own = cents(l.discount ?? 0);
    if (own > grossCents) throw new RangeError("A line discount is more than the line amount.");
    return { rate: exempt ? 0 : rate, grossCents, own, left: grossCents - own };
  });
  const left = rows.reduce((s, r) => s + r.left, 0);

  let orderCents = 0;
  const od = opts.orderDiscount;
  if (od && Number(od.value) > 0) {
    if (od.type === "PERCENT") {
      if (Number(od.value) > 100) throw new RangeError("A percentage discount cannot be over 100.");
      orderCents = roundDiv(left * Number(od.value), 100);
    } else {
      orderCents = cents(od.value);
      if (orderCents > left) throw new RangeError("The discount is more than the sale.");
    }
  }

  // Share the order discount over the lines by what each has left; the last line takes the rounding.
  let given = 0;
  const shares = rows.map((r, i) => {
    const share = i === rows.length - 1 ? orderCents - given : left === 0 ? 0 : Math.min(r.left, roundDiv(orderCents * r.left, left));
    given += share;
    return share;
  });

  const out: LineAmounts[] = rows.map((r, i) => {
    const discountCents = r.own + shares[i];
    const base = r.grossCents - discountCents;
    if (base < 0) throw new RangeError("The discount is more than the sale.");
    const taxCents = included ? roundDiv(base * r.rate, 100 + r.rate) : roundDiv(base * r.rate, 100);
    return { grossCents: r.grossCents, discountCents, taxCents, totalCents: included ? base : base + taxCents };
  });
  const sum = (key: keyof LineAmounts) => out.reduce((s, l) => s + l[key], 0);
  return { subtotalCents: sum("grossCents"), discountCents: sum("discountCents"), orderDiscountCents: orderCents, taxCents: sum("taxCents"), totalCents: sum("totalCents"), lines: out };
}
