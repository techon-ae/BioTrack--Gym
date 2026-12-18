import PDFDocument from "pdfkit";
import { cellText, isNumericColumn, type ReportColumn, type ReportRow } from "@biometric/shared";

import { ACCENT, INK, MUTED, RULE as LINE, hRule } from "../../common/pdf/pdf-kit";

const MARGIN = 36;
const HEADER_H = 22;
/** More text columns than this do not fit across A4, so the report is printed on A3. */
const MAX_A4_COLUMNS = 18;

export interface ReportPdfInput {
  title: string;
  description: string;
  /** "17 Nov 2026 - 17 Nov 2026" style range text. */
  period: string;
  /** Filters in plain words, e.g. "Department: ELV". */
  filters: string[];
  /** Headline figures (e.g. money per method), printed as a strip under the heading. */
  summary?: { label: string; value: string }[];
  columns: ReportColumn[];
  rows: ReportRow[];
  truncated: boolean;
  generatedAt: string;
  /** Whose report it is: printed at the top, with the logo when there is one. */
  company?: { name: string; details: string; logo: Buffer | null };
}

/**
 * Column widths from the longest text in each, squeezed or stretched to the page width. On a very
 * wide report only the longest word of a heading counts, since headings wrap and values must not be cut.
 */
function columnWidths(columns: ReportColumn[], rows: ReportRow[], total: number, fontSize: number, wide: boolean): number[] {
  const char = fontSize * (wide ? 0.62 : 0.55);
  // Headings are bold capitals, about a fifth wider than ordinary text.
  const heading = (c: ReportColumn) => (wide ? Math.ceil(Math.max(...c.label.split(" ").map((w) => w.length)) * 1.2) : c.label.length);
  const wanted = columns.map((c) => {
    const sample = rows.slice(0, 200);
    const longest = sample.reduce((m, r) => Math.max(m, cellText(c, r[c.key]).length), heading(c));
    if (isDayColumn(c)) return fontSize * 2.4;
    return Math.max(28, Math.min(longest, 36) * char + 14);
  });
  // Day columns keep a fixed narrow width; the other columns share what is left.
  const fixed = columns.reduce((a, c, i) => a + (isDayColumn(c) ? wanted[i] : 0), 0);
  const flexSum = wanted.reduce((a, w, i) => a + (isDayColumn(columns[i]) ? 0 : w), 0);
  const flexTotal = Math.max(total - fixed, total * 0.4);
  const raw = wanted.map((w, i) => (isDayColumn(columns[i]) ? w : (w / flexSum) * flexTotal));
  const rawSum = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => (w / rawSum) * total);
}

function isDayColumn(c: ReportColumn): boolean {
  return /^d\d+$/.test(c.key);
}

const LETTER_COLOR: Record<string, string> = { P: "#059669", A: "#e11d48", HD: "#d97706", I: "#d97706", N: "#64748b", L: "#7c3aed", H: "#0284c7", W: "#94a3b8" };

/** The logo at the start of the heading. False when there is none or it cannot be read. */
function drawLogo(doc: InstanceType<typeof PDFDocument>, logo: Buffer | null): boolean {
  if (!logo) return false;
  try {
    doc.image(logo, MARGIN, MARGIN, { fit: [44, 44] });
    return true;
  } catch {
    // A damaged picture must not stop the report: it is printed without it.
    return false;
  }
}

/**
 * A printable report: coloured title band, filter line, a table with a repeated header, striped
 * rows and right-aligned numbers, and a footer with page numbers. Landscape, A3 for very wide reports.
 */
export function reportToPdf(input: ReportPdfInput): Promise<Buffer> {
  const { columns, rows } = input;
  const wide = columns.filter((c) => !isDayColumn(c)).length > MAX_A4_COLUMNS;
  const doc = new PDFDocument({ size: wide ? "A3" : "A4", layout: "landscape", margin: MARGIN, bufferPages: true, info: { Title: input.title } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const pageW = doc.page.width;
  const pageH = doc.page.height;
  const inner = pageW - MARGIN * 2;
  const fontSize = columns.length > 14 ? 6.5 : columns.length > 9 ? 7.5 : 8.5;
  const rowH = fontSize + 10;
  const widths = columnWidths(columns, rows, inner, fontSize, wide);
  const right = columns.map(isNumericColumn);
  const cellPad = wide ? 3 : 6;

  // Heading (first page only): company on the left, the report's name and period on the right.
  const company = input.company;
  const left = drawLogo(doc, company?.logo ?? null) ? MARGIN + 56 : MARGIN;
  if (company) {
    doc.font("Helvetica-Bold").fontSize(11).fillColor(INK).text(company.name, left, MARGIN + 2, { width: inner * 0.55, lineBreak: false, ellipsis: true });
    if (company.details) doc.font("Helvetica").fontSize(7.5).fillColor(MUTED).text(company.details, left, MARGIN + 17, { width: inner * 0.55, lineBreak: false, ellipsis: true });
  }
  doc.font("Helvetica-Bold").fontSize(20).fillColor(ACCENT).text(input.title, MARGIN, MARGIN, { width: inner, align: "right", lineBreak: false });
  doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(`${input.period}   |   ${rows.length} ${rows.length === 1 ? "row" : "rows"}`, MARGIN, MARGIN + 26, { width: inner, align: "right", lineBreak: false });
  let y = MARGIN + 52;
  hRule(doc, y, MARGIN, MARGIN + inner, INK, 1.5);
  y += 10;

  if (input.summary?.length) {
    const cell = Math.min(150, inner / input.summary.length);
    input.summary.forEach((t, i) => {
      const x = MARGIN + i * cell;
      doc.font("Helvetica").fontSize(7).fillColor(MUTED).text(t.label.toUpperCase(), x, y, { width: cell - 8, lineBreak: false, ellipsis: true, characterSpacing: 0.8 });
      doc.font("Helvetica-Bold").fontSize(11).fillColor(INK).text(t.value, x, y + 11, { width: cell - 8, lineBreak: false, ellipsis: true });
    });
    y += 36;
    hRule(doc, y - 6, MARGIN, MARGIN + inner);
  }
  if (input.filters.length) {
    doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(input.filters.join("   |   "), MARGIN, y + 2, { width: inner, lineBreak: false, ellipsis: true });
    y += 18;
  }
  y += 6;

  // On a very wide report headings wrap by words, and the band grows to hold the tallest one.
  doc.font("Helvetica-Bold").fontSize(fontSize - 0.5);
  const headerH = columns.reduce((h, c, i) => (!wide || isDayColumn(c) ? h : Math.max(h, doc.heightOfString(c.label.toUpperCase(), { width: widths[i] - cellPad * 2 }) + 15)), HEADER_H);

  const drawHeader = () => {
    let x = MARGIN;
    doc.font("Helvetica-Bold").fontSize(fontSize - 0.5).fillColor(MUTED);
    columns.forEach((c, i) => {
      const hp = isDayColumn(c) ? 1 : cellPad;
      doc.text(c.label.toUpperCase(), x + hp, y + 7.5, { width: widths[i] - hp * 2, align: right[i] ? "right" : isDayColumn(c) ? "center" : "left", lineBreak: wide && !isDayColumn(c), ellipsis: true });
      x += widths[i];
    });
    hRule(doc, y + headerH - 2, MARGIN, MARGIN + inner, INK, 0.8);
    y += headerH + 3;
  };

  drawHeader();
  const bottom = pageH - MARGIN - 18;

  if (rows.length === 0) {
    doc.font("Helvetica").fontSize(10).fillColor(MUTED).text("No rows for these dates and filters.", MARGIN, y + 20, { width: inner, align: "center" });
  }

  rows.forEach((row) => {
    if (y + rowH > bottom) {
      doc.addPage();
      y = MARGIN;
      drawHeader();
    }
    let x = MARGIN;
    columns.forEach((c, i) => {
      const text = cellText(c, row[c.key]) || "-";
      const isDay = isDayColumn(c);
      const pad = isDay ? 1 : cellPad;
      const strong = c.key === "member";
      doc
        .font(strong || (isDay && LETTER_COLOR[text]) ? "Helvetica-Bold" : "Helvetica")
        .fontSize(fontSize)
        .fillColor(text === "-" ? "#cbd5e1" : isDay && LETTER_COLOR[text] ? LETTER_COLOR[text] : strong ? INK : "#334155")
        .text(text, x + pad, y + (rowH - fontSize) / 2 - 1, { width: widths[i] - pad * 2, align: right[i] ? "right" : isDay ? "center" : "left", lineBreak: false, ellipsis: true, height: wide && !isDay ? fontSize + 1 : undefined });
      x += widths[i];
    });
    doc.moveTo(MARGIN, y + rowH).lineTo(MARGIN + inner, y + rowH).lineWidth(0.4).strokeColor(LINE).stroke();
    y += rowH;
  });

  if (input.truncated) {
    doc.font("Helvetica-Oblique").fontSize(8).fillColor("#b45309").text(`Only the first ${rows.length.toLocaleString("en-US")} rows are shown. Narrow the dates or filters, or export to Excel for up to 50,000 rows.`, MARGIN, y + 8, { width: inner, lineBreak: false });
  }

  // Footer on every page
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    // The footer sits in the bottom margin; with a margin there, writing it would start a new page.
    doc.page.margins.bottom = 0;
    doc.font("Helvetica").fontSize(7.5).fillColor(MUTED);
    doc.text(`${input.title}  |  Generated ${input.generatedAt}`, MARGIN, pageH - MARGIN + 4, { width: inner / 2, align: "left", lineBreak: false });
    doc.text(`Page ${i - range.start + 1} of ${range.count}`, MARGIN + inner / 2, pageH - MARGIN + 4, { width: inner / 2, align: "right", lineBreak: false });
  }
  doc.end();
  return done;
}
