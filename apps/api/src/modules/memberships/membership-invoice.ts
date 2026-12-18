import PDFDocument from "pdfkit";
import { fromCents, permittedDaysText, SUBSCRIPTION_STATUS_LABEL, toCents, type SubscriptionStatus } from "@biometric/shared";
import { ACCENT, ALERT, INK, MUTED, captioned, dayText, finish, hRule, letterhead, localDayText } from "../../common/pdf/pdf-kit";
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
  /** Company time zone: payment moments are printed as days in it. */
  timeZone: string;
}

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

/** A4 invoice: letterhead, reference strip, parties, one amounts table and the payments. */
export function fullInvoicePdf(input: InvoiceInput): Promise<Buffer> {
  const m = input.membership;
  const a = amounts(input);
  const cur = input.currency;
  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: `Invoice ${m.invoiceNumber}` } });
  const left = 48;
  const right = doc.page.width - 48;
  const width = right - left;

  // Letterhead on the left, the document name on the right.
  const headEnd = letterhead(doc, input.company, input.taxNumber, left, 46, width - 170);
  doc.font("Helvetica-Bold").fontSize(22).fillColor(ACCENT).text(input.taxRate > 0 ? "Tax invoice" : "Invoice", left, 46, { width, align: "right" });
  if (m.status === "CANCELLED") doc.font("Helvetica-Bold").fontSize(9).fillColor(ALERT).text("CANCELLED", left, 74, { width, align: "right", characterSpacing: 1 });

  let y = Math.max(headEnd, 100) + 14;
  hRule(doc, y, left, right, INK, 1.5);
  y += 14;

  // Reference strip.
  const status = SUBSCRIPTION_STATUS_LABEL[m.status as SubscriptionStatus] ?? m.status;
  const cell = width / 4;
  captioned(doc, "Invoice no.", m.invoiceNumber, left, y, cell - 8);
  captioned(doc, "Issued", dayText(input.issuedOn), left + cell, y, cell - 8);
  captioned(doc, "Branch", m.branchName, left + cell * 2, y, cell - 8);
  captioned(doc, "Membership status", status, left + cell * 3, y, cell - 8);
  y += 40;
  hRule(doc, y, left, right);
  y += 16;

  // Parties.
  const block = (title: string, lines: [string, string][], bx: number, bw: number) => {
    doc.font("Helvetica-Bold").fontSize(7).fillColor(MUTED).text(title.toUpperCase(), bx, y, { characterSpacing: 0.8 });
    let by = y + 14;
    for (const [k, v] of lines) {
      doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(k, bx, by, { width: 62 });
      doc.fillColor(INK).text(v, bx + 66, by, { width: bw - 70 });
      by = Math.max(doc.y, by + 12) + 3;
    }
    return by;
  };
  const half = width / 2;
  const yA = block("Billed to", [["Name", m.memberName], ["Member no.", m.memberCode], ["Phone", m.memberPhone ?? "-"]], left, half - 16);
  const yB = block(
    "Membership",
    [
      ["Plan", m.planName + (input.planLength ? ` (${input.planLength})` : "")],
      ["Period", `${dayText(m.startDate)} to ${dayText(m.endDate)}`],
      ["Days", permittedDaysText(m.permittedDays)],
      ["Trainer", m.trainerName ?? "-"],
    ],
    left + half,
    half
  );
  y = Math.max(yA, yB) + 14;

  // Amounts: a header with a rule under it, no filled bars.
  const amountX = right - 120;
  doc.font("Helvetica-Bold").fontSize(7).fillColor(MUTED).text("DESCRIPTION", left, y, { characterSpacing: 0.8 }).text("AMOUNT", amountX, y, { width: 120, align: "right", characterSpacing: 0.8 });
  y += 13;
  hRule(doc, y, left, right, INK, 0.8);
  y += 9;
  const line = (label: string, value: string, o: { bold?: boolean; color?: string } = {}) => {
    doc.font(o.bold ? "Helvetica-Bold" : "Helvetica").fontSize(9.5).fillColor(o.color ?? INK).text(label, left, y, { width: amountX - left - 10 }).text(value, amountX, y, { width: 120, align: "right" });
    y += 19;
  };
  line(`${m.planName} membership`, money(a.price, cur));
  if (a.discount > 0) line("Discount", `- ${money(a.discount, cur)}`);
  if (a.tax > 0) line(input.pricesIncludeTax ? `VAT ${input.taxRate}% (included)` : `VAT ${input.taxRate}%`, money(a.tax, cur));
  hRule(doc, y - 3, left, right);
  y += 5;
  line("Total", money(a.grand, cur), { bold: true });
  line("Paid", money(a.paid, cur));
  hRule(doc, y - 3, amountX - 70, right, ACCENT, 1.2);
  y += 5;
  line("Balance due", money(a.balance, cur), { bold: true, color: a.balance > 0 ? ALERT : ACCENT });

  // Payments.
  if (input.payments.length > 0) {
    y += 16;
    doc.font("Helvetica-Bold").fontSize(7).fillColor(MUTED).text("PAYMENTS RECEIVED", left, y, { characterSpacing: 0.8 });
    y += 13;
    hRule(doc, y, left, right, INK, 0.8);
    y += 7;
    const cols = { date: left, method: left + 90, ref: left + 230 };
    for (const p of input.payments) {
      doc.font("Helvetica").fontSize(9).fillColor(p.voidedAt ? MUTED : INK);
      doc.text(localDayText(p.paidAt, input.timeZone), cols.date, y, { width: 84 });
      doc.text(p.method + (p.voidedAt ? " (voided)" : ""), cols.method, y, { width: 134 });
      doc.text(p.reference ?? "", cols.ref, y, { width: amountX - cols.ref - 10 });
      doc.text(money(toCents(p.amount), cur), amountX, y, { width: 120, align: "right" });
      y += 17;
      hRule(doc, y - 4, left, right);
    }
  }

  // Footer.
  const fy = doc.page.height - 74;
  hRule(doc, fy, left, right);
  doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(input.footer || "Thank you.", left, fy + 8, { width, align: "center", lineBreak: false });
  return finish(doc);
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
  row("Date", dayText(input.issuedOn));
  rule();
  row("Member", m.memberName);
  row("Code", m.memberCode);
  row("Plan", m.planName);
  row("From", dayText(m.startDate));
  row("To", dayText(m.endDate));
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
    for (const p of input.payments) row(`${localDayText(p.paidAt, input.timeZone)} ${p.method}${p.voidedAt ? " (void)" : ""}`, money(toCents(p.amount), cur));
  }
  if (input.footer) {
    rule();
    center(input.footer, 7);
  }
  return finish(doc);
}
