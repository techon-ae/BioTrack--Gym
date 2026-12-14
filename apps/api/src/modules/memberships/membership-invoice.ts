import PDFDocument from "pdfkit";
import { fromCents, permittedDaysText, SUBSCRIPTION_STATUS_LABEL, toCents, type SubscriptionStatus } from "@biometric/shared";
import type { MembershipPayment, MembershipRow } from "./memberships.service";

export interface InvoiceInput {
  membership: MembershipRow;
  payments: MembershipPayment[];
  company: { name: string; details: string; logo: Buffer | null };
  currency: string;
  /** Percent, e.g. 5; 0 = no tax line. */
  taxRate: number;
  taxNumber: string | null;
  pricesIncludeTax: boolean;
  footer: string | null;
  /** The plan's length, e.g. "3 months", when it still exists. */
  planLength: string | null;
  /** Local date of the sale. */
  issuedOn: string;
}

const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const PRIMARY = "#2f6bff";

/** Amounts of the invoice in cents: tax is worked out from the final price. */
function amounts(input: InvoiceInput) {
  const m = input.membership;
  const total = toCents(m.totalAmount);
  const paid = input.payments.filter((p) => !p.voidedAt).reduce((sum, p) => sum + toCents(p.amount), 0);
  const tax = input.taxRate > 0
    ? input.pricesIncludeTax
      ? Math.round((total * input.taxRate) / (100 + input.taxRate))
      : Math.round((total * input.taxRate) / 100)
    : 0;
  const grand = input.pricesIncludeTax ? total : total + tax;
  return { price: toCents(m.price), discount: toCents(m.discountAmount), total, tax, grand, paid, balance: Math.max(0, grand - paid) };
}

const money = (cents: number, currency: string) => `${currency} ${fromCents(cents)}`;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const when = (d: Date) => d.toISOString().slice(0, 10);

function done(doc: InstanceType<typeof PDFDocument>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}

/** A4 invoice: company band, member and membership details, amounts and payments. */
export function fullInvoicePdf(input: InvoiceInput): Promise<Buffer> {
  const m = input.membership;
  const a = amounts(input);
  const cur = input.currency;
  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: `Invoice ${m.invoiceNumber}` } });
  const left = 48;
  const width = doc.page.width - 96;

  // Header
  let x = left;
  if (input.company.logo) {
    try {
      doc.image(input.company.logo, left, 44, { fit: [56, 56] });
      x = left + 68;
    } catch {
      // A damaged logo must not stop the invoice.
    }
  }
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(16).text(input.company.name, x, 48, { width: width - 200 });
  doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(input.company.details, x, doc.y + 2, { width: width - 200 });
  if (input.taxNumber) doc.text(`TRN: ${input.taxNumber}`, x, doc.y + 2);
  doc.font("Helvetica-Bold").fontSize(18).fillColor(PRIMARY).text(input.taxRate > 0 ? "TAX INVOICE" : "INVOICE", left, 48, { width, align: "right" });
  doc.font("Helvetica").fontSize(9).fillColor(INK).text(`No. ${m.invoiceNumber}`, left, 72, { width, align: "right" });
  doc.text(`Date ${day(input.issuedOn)}`, left, 85, { width, align: "right" });

  let y = Math.max(doc.y, 120) + 16;
  doc.moveTo(left, y).lineTo(left + width, y).strokeColor(LINE).stroke();
  y += 14;

  // Member and membership
  const block = (title: string, lines: [string, string][], bx: number) => {
    doc.font("Helvetica-Bold").fontSize(9).fillColor(MUTED).text(title.toUpperCase(), bx, y);
    let by = y + 14;
    for (const [k, v] of lines) {
      doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(k, bx, by, { width: 80 });
      doc.fillColor(INK).text(v, bx + 80, by, { width: width / 2 - 90 });
      by = doc.y + 3;
    }
    return by;
  };
  const yA = block("Bill to", [["Member", m.memberName], ["Code", m.memberCode], ["Phone", m.memberPhone ?? "-"]], left);
  const yB = block(
    "Membership",
    [
      ["Plan", m.planName + (input.planLength ? ` (${input.planLength})` : "")],
      ["Period", `${day(m.startDate)} to ${day(m.endDate)}`],
      ["Days", permittedDaysText(m.permittedDays)],
      ["Trainer", m.trainerName ?? "-"],
      ["Branch", m.branchName],
      ["Status", SUBSCRIPTION_STATUS_LABEL[m.status as SubscriptionStatus] ?? m.status],
    ],
    left + width / 2
  );
  y = Math.max(yA, yB) + 16;

  // Amounts table
  doc.rect(left, y, width, 20).fill("#eef2ff");
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(9).text("Description", left + 8, y + 6).text("Amount", left, y + 6, { width: width - 8, align: "right" });
  y += 26;
  const line = (label: string, value: string, bold = false) => {
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9.5).fillColor(INK).text(label, left + 8, y).text(value, left, y, { width: width - 8, align: "right" });
    y += 18;
  };
  line(`${m.planName} membership`, money(a.price, cur));
  if (a.discount > 0) line("Discount", `- ${money(a.discount, cur)}`);
  if (a.tax > 0) line(input.pricesIncludeTax ? `VAT ${input.taxRate}% (included)` : `VAT ${input.taxRate}%`, money(a.tax, cur));
  doc.moveTo(left, y).lineTo(left + width, y).strokeColor(LINE).stroke();
  y += 6;
  line("Total", money(a.grand, cur), true);
  line("Paid", money(a.paid, cur));
  line("Balance due", money(a.balance, cur), true);

  // Payments
  if (input.payments.length > 0) {
    y += 10;
    doc.font("Helvetica-Bold").fontSize(9).fillColor(MUTED).text("PAYMENTS", left, y);
    y += 14;
    for (const p of input.payments) {
      const text = `${when(p.paidAt)}  ${p.method}${p.reference ? `  ref ${p.reference}` : ""}${p.voidedAt ? "  (voided)" : ""}`;
      doc.font("Helvetica").fontSize(9).fillColor(p.voidedAt ? MUTED : INK).text(text, left + 8, y).text(money(toCents(p.amount), cur), left, y, { width: width - 8, align: "right" });
      y += 15;
    }
  }

  if (input.footer) doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(input.footer, left, doc.page.height - 90, { width, align: "center" });
  return done(doc);
}

/** 80 mm thermal receipt: one narrow column, as tall as it needs. */
export function smallInvoicePdf(input: InvoiceInput): Promise<Buffer> {
  const m = input.membership;
  const a = amounts(input);
  const cur = input.currency;
  const width = 226; // 80 mm
  const pad = 10;
  const inner = width - pad * 2;
  const height = 300 + input.payments.length * 14 + (input.footer ? 30 : 0);
  const doc = new PDFDocument({ size: [width, height], margin: pad, info: { Title: `Receipt ${m.invoiceNumber}` } });

  const center = (text: string, size = 8, bold = false) =>
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor("#000").text(text, pad, doc.y, { width: inner, align: "center" });
  const row = (label: string, value: string, bold = false) => {
    const y = doc.y;
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(8).fillColor("#000").text(label, pad, y, { width: inner * 0.55 });
    const after = doc.y;
    doc.text(value, pad, y, { width: inner, align: "right" });
    doc.y = Math.max(after, doc.y);
  };
  const rule = () => {
    doc.moveDown(0.3);
    doc.moveTo(pad, doc.y).lineTo(width - pad, doc.y).dash(2, { space: 2 }).strokeColor("#000").stroke().undash();
    doc.moveDown(0.4);
  };

  doc.y = pad;
  center(input.company.name, 10, true);
  if (input.company.details) center(input.company.details, 7);
  if (input.taxNumber) center(`TRN: ${input.taxNumber}`, 7);
  doc.moveDown(0.3);
  center(input.taxRate > 0 ? "TAX INVOICE" : "RECEIPT", 9, true);
  row("No.", m.invoiceNumber);
  row("Date", day(input.issuedOn));
  rule();
  row("Member", m.memberName);
  row("Code", m.memberCode);
  row("Plan", m.planName);
  row("From", day(m.startDate));
  row("To", day(m.endDate));
  if (m.trainerName) row("Trainer", m.trainerName);
  rule();
  row("Price", money(a.price, cur));
  if (a.discount > 0) row("Discount", `- ${money(a.discount, cur)}`);
  if (a.tax > 0) row(input.pricesIncludeTax ? `VAT ${input.taxRate}% incl.` : `VAT ${input.taxRate}%`, money(a.tax, cur));
  row("TOTAL", money(a.grand, cur), true);
  row("Paid", money(a.paid, cur));
  row("Balance", money(a.balance, cur), true);
  if (input.payments.length > 0) {
    rule();
    for (const p of input.payments) row(`${when(p.paidAt)} ${p.method}${p.voidedAt ? " (void)" : ""}`, money(toCents(p.amount), cur));
  }
  if (input.footer) {
    rule();
    center(input.footer, 7);
  }
  return done(doc);
}

