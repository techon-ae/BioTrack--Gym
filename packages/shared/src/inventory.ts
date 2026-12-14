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
