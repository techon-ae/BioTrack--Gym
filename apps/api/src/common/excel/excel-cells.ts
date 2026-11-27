import { BadRequestException } from "@nestjs/common";
import ExcelJS from "exceljs";

/** The text of a cell, whatever Excel stored in it (text, number, date, rich text, formula). */
export function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    const v = value as unknown as Record<string, unknown>;
    if (Array.isArray(v.richText)) return (v.richText as { text: string }[]).map((t) => t.text).join("").trim();
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text ?? "").trim();
    return "";
  }
  return String(value).trim();
}

const realDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
};

/** "2026-12-01" or day first "01/12/2026", "1-12-2026", "01.12.2026" -> "2026-12-01"; null when it is not a date. */
export function toIsoDate(text: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) return realDate(text) ? text : null;
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (dmy) {
    const out = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    return realDate(out) ? out : null;
  }
  return null;
}

/**
 * Reads the first sheet of an uploaded .xlsx: row 1 is the header, every other line with something in it
 * becomes one object with the named columns, in order, plus its row number.
 */
export async function readFirstSheet<K extends string>(
  file: Buffer | undefined,
  columns: readonly K[],
  maxRows: number
): Promise<(Record<K, string> & { row: number })[]> {
  if (!file || file.length === 0) throw new BadRequestException("Choose an Excel file (.xlsx).");
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(file as unknown as ArrayBuffer);
  } catch {
    throw new BadRequestException("Could not read the file. Upload an Excel file (.xlsx), ideally from the template.");
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BadRequestException("The file has no sheet.");
  const out: (Record<K, string> & { row: number })[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, number) => {
    if (number === 1) return;
    const values = Object.fromEntries(columns.map((c, i) => [c, cellText(row.getCell(i + 1).value)])) as Record<K, string>;
    if (columns.some((c) => values[c])) out.push({ ...values, row: number });
  });
  if (out.length === 0) throw new BadRequestException("The file has no lines to import. Fill the first sheet.");
  if (out.length > maxRows) {
    throw new BadRequestException(`The file has ${out.length} lines. Upload at most ${maxRows} at a time.`);
  }
  return out;
}
