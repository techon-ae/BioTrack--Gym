import PDFDocument from "pdfkit";
import type { PayDetails } from "@biometric/shared";

const INK = "#0f172a";
const MUTED = "#64748b";
const PRIMARY = "#2f6bff";
const BAND = "#eef2ff";
const LINE = "#e2e8f0";
const MARGIN = 40;

export interface PayslipInput {
  company: { name: string; details: string; logo: Buffer | null };
  month: string;
  currency: string;
  decimals: number;
  person: { name: string; code: string; branch: string | null; department: string | null };
  basic: string;
  additions: string;
  deductions: string;
  net: string;
  details: PayDetails;
  /** Plain words, e.g. "Bank transfer, Emirates NBD, account ending 1234". Never the whole number. */
  payment: string | null;
}

const monthText = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** One person's payslip for one finalised month, on A4. Only figures saved on the run line are used. */
export function payslipToPdf(input: PayslipInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: MARGIN, info: { Title: `Payslip ${input.month} ${input.person.code}` } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const pageW = doc.page.width;
  const inner = pageW - MARGIN * 2;
  const money = (amount: string | null) =>
    amount === null ? "-" : `${Number(amount).toLocaleString("en-US", { minimumFractionDigits: input.decimals, maximumFractionDigits: input.decimals })} ${input.currency}`;

  // Title band
  doc.rect(0, 0, pageW, 86).fill(PRIMARY);
  let left = MARGIN;
  if (input.company.logo) {
    try {
      doc.image(input.company.logo, MARGIN, 18, { fit: [48, 48] });
      left = MARGIN + 60;
    } catch {
      // A logo pdfkit cannot read is left out.
    }
  }
  doc.font("Helvetica-Bold").fontSize(16).fillColor("#ffffff").text(input.company.name, left, 22, { width: inner * 0.6, lineBreak: false, ellipsis: true });
  doc.font("Helvetica").fontSize(8).fillColor("#dbe7ff").text(input.company.details, left, 44, { width: inner * 0.6, height: 30, ellipsis: true });
  doc.font("Helvetica-Bold").fontSize(18).fillColor("#ffffff").text("Payslip", MARGIN, 22, { width: inner, align: "right" });
  doc.font("Helvetica").fontSize(10).fillColor("#dbe7ff").text(monthText(input.month), MARGIN, 46, { width: inner, align: "right" });

  // Person
  let y = 104;
  const pair = (label: string, value: string | null, x: number, w: number) => {
    doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(label.toUpperCase(), x, y, { width: w });
    doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(value || "-", x, y + 11, { width: w, lineBreak: false, ellipsis: true });
  };
  const half = inner / 2;
  pair("Employee", input.person.name, MARGIN, half);
  pair("Employee ID", input.person.code, MARGIN + half, half);
  y += 32;
  pair("Department", input.person.department, MARGIN, half);
  pair("Branch", input.person.branch, MARGIN + half, half);
  y += 32;
  const d = input.details;
  pair("Monthly salary", money(d.monthlySalary), MARGIN, half);
  pair("Days paid", `${d.paidDays} of ${d.calendarDays}`, MARGIN + half, half);
  y += 40;

  // Earnings and deductions
  const earnings: [string, string | null][] = [["Basic salary", input.basic]];
  const deductions: [string, string | null][] = [];
  for (const f of d.lines) (f.effect === "SUBTRACT" ? deductions : earnings).push([f.name, f.amount]);
  for (const x of d.extras ?? []) (x.effect === "SUBTRACT" ? deductions : earnings).push([x.name, x.amount]);

  const table = (title: string, rows: [string, string | null][], total: string) => {
    doc.roundedRect(MARGIN, y, inner, 20, 4).fill(BAND);
    doc.font("Helvetica-Bold").fontSize(9).fillColor(PRIMARY).text(title.toUpperCase(), MARGIN + 8, y + 6);
    y += 26;
    for (const [name, amount] of rows.length ? rows : [["None", null] as [string, null]]) {
      if (y > doc.page.height - 120) {
        doc.addPage();
        y = MARGIN;
      }
      doc.font("Helvetica").fontSize(9).fillColor(INK).text(name, MARGIN + 8, y, { width: inner * 0.65, lineBreak: false, ellipsis: true });
      doc.text(money(amount), MARGIN, y, { width: inner - 8, align: "right" });
      y += 15;
      doc.moveTo(MARGIN, y - 3).lineTo(MARGIN + inner, y - 3).strokeColor(LINE).lineWidth(0.5).stroke();
    }
    doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("Total", MARGIN + 8, y + 2);
    doc.text(money(total), MARGIN, y + 2, { width: inner - 8, align: "right" });
    y += 26;
  };
  const earned = (Number(input.basic) + Number(input.additions)).toFixed(input.decimals);
  table("Earnings", earnings, earned);
  table("Deductions", deductions, input.deductions);

  // Net pay
  doc.roundedRect(MARGIN, y, inner, 34, 5).fill(PRIMARY);
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#ffffff").text("Net pay", MARGIN + 10, y + 11);
  doc.fontSize(13).text(money(input.net), MARGIN, y + 10, { width: inner - 10, align: "right" });
  y += 48;

  if (input.payment) {
    doc.font("Helvetica").fontSize(8).fillColor(MUTED).text("PAID BY", MARGIN, y);
    doc.font("Helvetica").fontSize(9).fillColor(INK).text(input.payment, MARGIN, y + 11, { width: inner });
    y += 30;
  }
  doc.font("Helvetica-Oblique").fontSize(7.5).fillColor(MUTED).text("Worked out from the finalised payroll of this month. This payslip was made by the system and needs no signature.", MARGIN, y, { width: inner });

  doc.end();
  return done;
}
