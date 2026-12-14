import ExcelJS from "exceljs";
import { cellText, isNumericColumn, type ReportColumn, type ReportRow } from "@biometric/shared";

const MINUTES_PER_DAY = 1440;
const MAX_COLUMN_WIDTH = 40;

/**
 * An Excel workbook for one report: a bold header row that stays in view, then one line per
 * row. Minutes are real time values (shown as h:mm, so a column can be summed) and counts are
 * numbers; everything else is text, so a name that starts with "=" is never run as a formula.
 */
export async function reportToXlsx(title: string, columns: ReportColumn[], rows: ReportRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(title.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });

  sheet.columns = columns.map((column) => {
    const longest = rows.reduce((max, row) => Math.max(max, cellText(column, row[column.key]).length), column.label.length);
    return { header: column.label, key: column.key, width: Math.min(MAX_COLUMN_WIDTH, longest + 2) };
  });
  sheet.getRow(1).font = { bold: true };

  for (const row of rows) {
    sheet.addRow(
      Object.fromEntries(
        columns.map((column) => {
          const value = row[column.key];
          if (value === null || value === undefined) return [column.key, null];
          if (column.type === "minutes" && typeof value === "number") return [column.key, value / MINUTES_PER_DAY];
          if ((column.type === "number" || column.type === "money") && typeof value === "number") return [column.key, value];
          return [column.key, cellText(column, value)];
        })
      )
    );
  }
  columns.forEach((column, index) => {
    if (column.type === "minutes") sheet.getColumn(index + 1).numFmt = "[h]:mm";
    if (column.type === "money") sheet.getColumn(index + 1).numFmt = "0.00";
    if (isNumericColumn(column)) sheet.getColumn(index + 1).alignment = { horizontal: "right" };
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
