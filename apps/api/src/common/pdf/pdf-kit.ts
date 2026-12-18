import PDFDocument from "pdfkit";
import { localDateOf } from "@biometric/shared";

export type Pdf = InstanceType<typeof PDFDocument>;

/** One quiet palette for every printed invoice: near-black ink, one deep blue, grey for labels. */
export const INK = "#1b1f27";
export const MUTED = "#6b7280";
export const RULE = "#d4d7dd";
export const ACCENT = "#1e3a5f";
export const ALERT = "#9b1c1c";

/** "03 Mar 2026" from a plain `YYYY-MM-DD`. */
export const dayText = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/** The calendar day a moment fell on in the company's own time zone, as "03 Mar 2026". */
export const localDayText = (moment: Date, timeZone: string) => dayText(localDateOf(moment, timeZone || "UTC"));

export function finish(doc: Pdf): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}

export function hRule(doc: Pdf, y: number, x1: number, x2: number, color = RULE, weight = 0.6) {
  doc.save().moveTo(x1, y).lineTo(x2, y).lineWidth(weight).strokeColor(color).stroke().restore();
}

/** A small grey caption above a value: the label/value pairs of the page head. */
export function captioned(doc: Pdf, caption: string, value: string, x: number, y: number, width: number, valueColor = INK) {
  doc.font("Helvetica").fontSize(7).fillColor(MUTED).text(caption.toUpperCase(), x, y, { width, characterSpacing: 0.8 });
  doc.font("Helvetica-Bold").fontSize(10).fillColor(valueColor).text(value, x, y + 11, { width });
}

/** The company's logo (when it reads) beside its name and contact line; returns the y below it. */
export function letterhead(doc: Pdf, company: { name: string; details: string; logo: Buffer | null }, taxNumber: string | null, x: number, y: number, width: number): number {
  let tx = x;
  if (company.logo) {
    try {
      doc.image(company.logo, x, y, { fit: [54, 54] });
      tx = x + 66;
    } catch {
      // A damaged logo is left out; the page still prints.
    }
  }
  doc.font("Helvetica-Bold").fontSize(15).fillColor(INK).text(company.name, tx, y + 2, { width });
  doc.font("Helvetica").fontSize(8).fillColor(MUTED);
  if (company.details) doc.text(company.details, tx, doc.y + 2, { width });
  if (taxNumber) doc.text(`Tax number ${taxNumber}`, tx, doc.y + 1, { width });
  return Math.max(doc.y, company.logo ? y + 54 : y);
}
