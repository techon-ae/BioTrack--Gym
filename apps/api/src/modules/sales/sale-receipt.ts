import PDFDocument from "pdfkit";
import { fromCents, quantityText, toCents } from "@biometric/shared";
import type { SaleDetail } from "./sales.service";

export interface ReceiptInput {
  sale: SaleDetail;
  company: { name: string; details: string; logo: Buffer | null };
  currency: string;
  taxNumber: string | null;
  pricesIncludeTax: boolean;
  footer: string | null;
}

const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const money = (amount: string | number, cur: string) => `${cur} ${typeof amount === "number" ? fromCents(amount) : fromCents(toCents(amount))}`;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const stamp = (d: Date) => d.toISOString().slice(0, 10);

function done(doc: InstanceType<typeof PDFDocument>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}

const paidOf = (s: SaleDetail) => s.payments.filter((p) => !p.voidedAt).reduce((sum, p) => sum + toCents(p.amount), 0);

/** The 80 mm till receipt. */
export function smallReceiptPdf(input: ReceiptInput): Promise<Buffer> {
  const s = input.sale;
  const cur = input.currency;
  const width = 226;
  const pad = 10;
  const inner = width - pad * 2;
  const height = 260 + s.lines.length * 24 + s.payments.length * 14 + (input.footer ? 30 : 0);
  const doc = new PDFDocument({ size: [width, height], margin: pad, info: { Title: `Receipt ${s.number}` } });

  const center = (text: string, size = 8, bold = false) =>
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor("#000").text(text, pad, doc.y, { width: inner, align: "center" });
  const row = (label: string, value: string, bold = false) => {
    const y = doc.y;
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(8).fillColor("#000").text(label, pad, y, { width: inner * 0.62 });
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
  center(Number(s.taxAmount) > 0 ? "TAX INVOICE" : "RECEIPT", 9, true);
  row("No.", s.number);
  row("Date", day(s.invoiceDate));
  row("Customer", s.memberName);
  if (s.status === "VOID") center("CANCELLED", 10, true);
  rule();
  for (const l of s.lines) {
    row(`${l.name}`, money(l.lineTotal, cur));
    doc.font("Helvetica").fontSize(7).fillColor(MUTED).text(`${quantityText(l.quantity)} x ${money(l.unitPrice, cur)}${Number(l.discount) > 0 ? `  (- ${money(l.discount, cur)})` : ""}`, pad, doc.y, { width: inner });
  }
  rule();
  row("Subtotal", money(s.subtotal, cur));
  if (Number(s.discountAmount) > 0) row("Discount", `- ${money(s.discountAmount, cur)}`);
  if (Number(s.taxAmount) > 0) row(input.pricesIncludeTax ? "VAT included" : "VAT", money(s.taxAmount, cur));
  row("TOTAL", money(s.total, cur), true);
  row("Paid", money(paidOf(s), cur));
  row("Balance", money(s.balance, cur), true);
  if (s.payments.length > 0) {
    rule();
    for (const p of s.payments) row(`${stamp(p.paidAt)} ${p.method}${p.voidedAt ? " (void)" : ""}`, money(p.amount, cur));
  }
  if (input.footer) {
    rule();
    center(input.footer, 7);
  }
  return done(doc);
}

/** The A4 invoice. */
export function fullReceiptPdf(input: ReceiptInput): Promise<Buffer> {
  const s = input.sale;
  const cur = input.currency;
  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: `Invoice ${s.number}` } });
  const left = 48;
  const right = doc.page.width - 48;
  const w = right - left;

  if (input.company.logo) {
    try {
      doc.image(input.company.logo, left, 44, { fit: [60, 40] });
    } catch {
      // An unreadable logo is left out; the invoice still prints.
    }
  }
  doc.font("Helvetica-Bold").fontSize(16).fillColor(INK).text(input.company.name, left + (input.company.logo ? 70 : 0), 48);
  if (input.company.details) doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(input.company.details, left + (input.company.logo ? 70 : 0), doc.y);
  if (input.taxNumber) doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(`TRN: ${input.taxNumber}`);
  doc.font("Helvetica-Bold").fontSize(20).fillColor(INK).text(Number(s.taxAmount) > 0 ? "TAX INVOICE" : "INVOICE", left, 48, { width: w, align: "right" });
  doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(s.number, left, doc.y, { width: w, align: "right" }).text(day(s.invoiceDate), left, doc.y, { width: w, align: "right" });
  if (s.status === "VOID") doc.font("Helvetica-Bold").fontSize(11).fillColor("#b91c1c").text("CANCELLED", left, doc.y, { width: w, align: "right" });

  doc.y = 130;
  doc.font("Helvetica-Bold").fontSize(9).fillColor(MUTED).text("BILLED TO", left, doc.y);
  doc.font("Helvetica").fontSize(11).fillColor(INK).text(s.memberName + (s.memberCode ? ` (${s.memberCode})` : ""), left, doc.y);
  doc.text(`Branch: ${s.branchName}`, left, doc.y);
  doc.moveDown(1);

  const cols = { name: left, qty: left + w * 0.5, price: left + w * 0.62, tax: left + w * 0.76, total: left + w * 0.86 };
  const header = doc.y;
  doc.font("Helvetica-Bold").fontSize(8).fillColor(MUTED);
  doc.text("ITEM", cols.name, header).text("QTY", cols.qty, header).text("PRICE", cols.price, header).text("VAT", cols.tax, header).text("TOTAL", cols.total, header, { width: right - cols.total, align: "right" });
  doc.moveTo(left, header + 14).lineTo(right, header + 14).strokeColor(LINE).stroke();
  doc.y = header + 20;
  for (const l of s.lines) {
    const y = doc.y;
    doc.font("Helvetica").fontSize(9).fillColor(INK);
    doc.text(l.name, cols.name, y, { width: cols.qty - cols.name - 8 });
    const after = doc.y;
    doc.text(quantityText(l.quantity), cols.qty, y).text(money(l.unitPrice, cur), cols.price, y, { width: cols.tax - cols.price - 4 }).text(`${Number(l.taxRate)}%`, cols.tax, y);
    doc.text(money(l.lineTotal, cur), cols.total, y, { width: right - cols.total, align: "right" });
    if (Number(l.discount) > 0) doc.fontSize(7).fillColor(MUTED).text(`Discount - ${money(l.discount, cur)}`, cols.name, after);
    doc.y = Math.max(after, doc.y) + 6;
  }
  doc.moveTo(left, doc.y).lineTo(right, doc.y).strokeColor(LINE).stroke();
  doc.moveDown(0.8);

  const total = (label: string, value: string, bold = false) => {
    const y = doc.y;
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(bold ? 11 : 9).fillColor(INK);
    doc.text(label, left + w * 0.55, y, { width: w * 0.25 }).text(value, left + w * 0.75, y, { width: w * 0.25, align: "right" });
    doc.y = y + (bold ? 18 : 14);
  };
  total("Subtotal", money(s.subtotal, cur));
  if (Number(s.discountAmount) > 0) total(s.discountName ? `Discount (${s.discountName})` : "Discount", `- ${money(s.discountAmount, cur)}`);
  if (Number(s.taxAmount) > 0) total(input.pricesIncludeTax ? "VAT included" : "VAT", money(s.taxAmount, cur));
  total("Total", money(s.total, cur), true);
  total("Paid", money(paidOf(s), cur));
  total("Balance", money(s.balance, cur), true);

  if (s.payments.length > 0) {
    doc.moveDown(0.5);
    doc.font("Helvetica-Bold").fontSize(8).fillColor(MUTED).text("PAYMENTS", left, doc.y);
    for (const p of s.payments) {
      doc.font("Helvetica").fontSize(9).fillColor(p.voidedAt ? MUTED : INK).text(`${stamp(p.paidAt)}  ${p.method}${p.reference ? ` (${p.reference})` : ""}${p.voidedAt ? "  void" : ""}`, left, doc.y, { continued: false });
      doc.text(money(p.amount, cur), left, doc.y - 12, { width: w, align: "right" });
    }
  }
  if (s.notes) doc.moveDown(0.8).font("Helvetica").fontSize(8).fillColor(MUTED).text(`Notes: ${s.notes}`, left, doc.y, { width: w });
  if (input.footer) doc.moveDown(1).font("Helvetica").fontSize(8).fillColor(MUTED).text(input.footer, left, doc.y, { width: w, align: "center" });
  return done(doc);
}
