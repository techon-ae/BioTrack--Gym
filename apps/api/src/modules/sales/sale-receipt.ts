import PDFDocument from "pdfkit";
import { fromCents, quantityText, toCents } from "@biometric/shared";
import { ACCENT, ALERT, INK, MUTED, captioned, dayText, finish, hRule, letterhead, localDayText } from "../../common/pdf/pdf-kit";
import type { SaleDetail } from "./sales.service";

export interface ReceiptInput {
  sale: SaleDetail;
  company: { name: string; details: string; logo: Buffer | null };
  currency: string;
  taxNumber: string | null;
  pricesIncludeTax: boolean;
  footer: string | null;
  /** Company time zone: payment moments are printed as days in it. */
  timeZone: string;
}

const money = (amount: string | number, cur: string) => `${cur} ${typeof amount === "number" ? fromCents(amount) : fromCents(toCents(amount))}`;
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
  row("Date", dayText(s.invoiceDate));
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
    for (const p of s.payments) row(`${localDayText(p.paidAt, input.timeZone)} ${p.method}${p.voidedAt ? " (void)" : ""}`, money(p.amount, cur));
  }
  if (input.footer) {
    rule();
    center(input.footer, 7);
  }
  return finish(doc);
}

/** The A4 invoice: letterhead, reference strip, an item table with rules only, totals and payments. */
export function fullReceiptPdf(input: ReceiptInput): Promise<Buffer> {
  const s = input.sale;
  const cur = input.currency;
  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: `Invoice ${s.number}` } });
  const left = 48;
  const right = doc.page.width - 48;
  const w = right - left;

  const headEnd = letterhead(doc, input.company, input.taxNumber, left, 46, w - 170);
  doc.font("Helvetica-Bold").fontSize(22).fillColor(ACCENT).text(Number(s.taxAmount) > 0 ? "Tax invoice" : "Invoice", left, 46, { width: w, align: "right" });
  if (s.status === "VOID") doc.font("Helvetica-Bold").fontSize(9).fillColor(ALERT).text("CANCELLED", left, 74, { width: w, align: "right", characterSpacing: 1 });

  let y = Math.max(headEnd, 100) + 14;
  hRule(doc, y, left, right, INK, 1.5);
  y += 14;
  const cell = w / 4;
  captioned(doc, "Invoice no.", s.number, left, y, cell - 8);
  captioned(doc, "Date", dayText(s.invoiceDate), left + cell, y, cell - 8);
  captioned(doc, "Branch", s.branchName, left + cell * 2, y, cell - 8);
  captioned(doc, "Billed to", s.memberName + (s.memberCode ? ` (${s.memberCode})` : ""), left + cell * 3, y, cell);
  y += 40;
  hRule(doc, y, left, right);
  y += 18;

  // Items: header rule, then one quiet line per item.
  const cols = { name: left, qty: left + w * 0.46, price: left + w * 0.56, tax: left + w * 0.74, total: left + w * 0.82 };
  doc.font("Helvetica-Bold").fontSize(7).fillColor(MUTED);
  doc.text("ITEM", cols.name, y, { characterSpacing: 0.8 });
  doc.text("QTY", cols.qty, y, { width: cols.price - cols.qty - 8, align: "right", characterSpacing: 0.8 });
  doc.text("PRICE", cols.price, y, { width: cols.tax - cols.price - 8, align: "right", characterSpacing: 0.8 });
  doc.text("VAT", cols.tax, y, { width: cols.total - cols.tax - 8, align: "right", characterSpacing: 0.8 });
  doc.text("TOTAL", cols.total, y, { width: right - cols.total, align: "right", characterSpacing: 0.8 });
  y += 13;
  hRule(doc, y, left, right, INK, 0.8);
  y += 8;
  for (const l of s.lines) {
    doc.font("Helvetica").fontSize(9).fillColor(INK);
    doc.text(l.name, cols.name, y, { width: cols.qty - cols.name - 10 });
    const after = doc.y;
    doc.text(quantityText(l.quantity), cols.qty, y, { width: cols.price - cols.qty - 8, align: "right" });
    doc.text(money(l.unitPrice, cur), cols.price, y, { width: cols.tax - cols.price - 8, align: "right" });
    doc.text(`${Number(l.taxRate)}%`, cols.tax, y, { width: cols.total - cols.tax - 8, align: "right" });
    doc.text(money(l.lineTotal, cur), cols.total, y, { width: right - cols.total, align: "right" });
    let next = after;
    if (Number(l.discount) > 0) {
      doc.font("Helvetica").fontSize(7.5).fillColor(MUTED).text(`Discount - ${money(l.discount, cur)}`, cols.name, after);
      next = doc.y;
    }
    y = Math.max(next, y + 12) + 7;
    hRule(doc, y - 3, left, right);
  }

  // Totals sit on the right, the balance set off by its own rules.
  y += 10;
  const lx = left + w * 0.56;
  const row = (label: string, value: string, o: { bold?: boolean; color?: string } = {}) => {
    doc.font(o.bold ? "Helvetica-Bold" : "Helvetica").fontSize(o.bold ? 10.5 : 9).fillColor(o.color ?? INK);
    doc.text(label, lx, y, { width: w * 0.22 }).text(value, lx + w * 0.22, y, { width: right - lx - w * 0.22, align: "right" });
    y += o.bold ? 20 : 16;
  };
  row("Subtotal", money(s.subtotal, cur));
  if (Number(s.discountAmount) > 0) row(s.discountName ? `Discount (${s.discountName})` : "Discount", `- ${money(s.discountAmount, cur)}`);
  if (Number(s.taxAmount) > 0) row(input.pricesIncludeTax ? "VAT included" : "VAT", money(s.taxAmount, cur));
  hRule(doc, y - 2, lx, right);
  y += 5;
  row("Total", money(s.total, cur), { bold: true });
  row("Paid", money(paidOf(s), cur));
  hRule(doc, y - 2, lx, right, ACCENT, 1.2);
  y += 5;
  const owed = toCents(s.balance) > 0;
  row("Balance due", money(s.balance, cur), { bold: true, color: owed ? ALERT : ACCENT });

  if (s.payments.length > 0) {
    y += 14;
    doc.font("Helvetica-Bold").fontSize(7).fillColor(MUTED).text("PAYMENTS RECEIVED", left, y, { characterSpacing: 0.8 });
    y += 13;
    hRule(doc, y, left, right, INK, 0.8);
    y += 7;
    for (const p of s.payments) {
      doc.font("Helvetica").fontSize(9).fillColor(p.voidedAt ? MUTED : INK);
      doc.text(localDayText(p.paidAt, input.timeZone), left, y, { width: 84 });
      doc.text(p.method + (p.voidedAt ? " (voided)" : ""), left + 90, y, { width: 140 });
      doc.text(p.reference ?? "", left + 236, y, { width: w - 236 - 130 });
      doc.text(money(p.amount, cur), right - 120, y, { width: 120, align: "right" });
      y += 17;
      hRule(doc, y - 4, left, right);
    }
  }
  if (s.notes) {
    y += 8;
    doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(`Notes: ${s.notes}`, left, y, { width: w });
  }

  const fy = doc.page.height - 74;
  hRule(doc, fy, left, right);
  doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(input.footer || "Thank you.", left, fy + 8, { width: w, align: "center", lineBreak: false });
  return finish(doc);
}
