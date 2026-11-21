import { BadRequestException, HttpException, Injectable } from "@nestjs/common";
import ExcelJS from "exceljs";
import { employees, and, eq, inArray, or, sql } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { inIds } from "../../common/scope/scope-filter";
import { ShiftsService } from "./shifts.service";
import { AssignmentsService } from "./assignments.service";

/** Most rows one file may hold, and most people per assignment call (the assignment API's own limit). */
export const IMPORT_MAX_ROWS = 1000;
const CHUNK = 100;

export interface ImportRowError {
  /** The row number in the sheet (the header is row 1). */
  row: number;
  message: string;
}

export interface ImportResult {
  /** Rows with data in the file. */
  total: number;
  /** Rows that passed the checks. */
  valid: number;
  /** People assigned (0 when only checking). */
  saved: number;
  applied: boolean;
  errors: ImportRowError[];
}

interface ParsedRow {
  row: number;
  code: string;
  shift: string;
  start: string;
  end: string | null;
}

const HEADERS = ["Employee ID", "Shift", "Start date", "End date (optional)"];

/** The text of a cell, whatever Excel stored in it (text, number, date, rich text, formula). */
function cellText(value: ExcelJS.CellValue): string {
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
function toIsoDate(text: string): string | null {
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
 * Assigns shifts to people from an Excel file: one line per person, naming their employee ID (or user ID),
 * the shift, the start date and an optional end date. Every line is checked first; people are then assigned
 * through the normal assignment rules (same clash, lock and access checks as the Assign shift dialog), a
 * group of lines with the same shift and dates in one call. Lines that fail are reported; the others still count.
 */
@Injectable()
export class AssignmentsImportService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly shiftsService: ShiftsService,
    private readonly assignments: AssignmentsService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** A blank workbook with the columns, one example line and the list of shift names to copy from. */
  async template(organizationId: string): Promise<Buffer> {
    const shifts = await this.shiftsService.listShifts(organizationId);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Assignments", { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = [
      { header: HEADERS[0], key: "code", width: 18 },
      { header: HEADERS[1], key: "shift", width: 30 },
      { header: HEADERS[2], key: "start", width: 16 },
      { header: HEADERS[3], key: "end", width: 22 },
    ];
    sheet.getRow(1).font = { bold: true };
    sheet.addRow({ code: "1001", shift: shifts[0]?.name ?? "General", start: "2026-12-01", end: "" });
    for (const c of ["A", "B", "C", "D"]) sheet.getColumn(c).numFmt = "@"; // keep IDs and dates as typed

    const help = workbook.addWorksheet("How to fill");
    help.columns = [{ width: 100 }];
    [
      "One line per person. Delete the example line before you upload.",
      "Employee ID: the person's employee code, or their user ID on the device.",
      "Shift: the exact name of a shift (see the list below).",
      "Start date: YYYY-MM-DD, for example 2026-12-01. It cannot be before today.",
      "End date: leave empty for no end.",
      "",
      "Shifts you can use:",
      ...shifts.map((s) => s.name),
    ].forEach((line, i) => {
      help.addRow([line]);
      if (i === 0 || line === "Shifts you can use:") help.getRow(i + 1).font = { bold: true };
    });
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async import(
    organizationId: string,
    userId: string | null,
    file: Buffer | undefined,
    branchScope: string[] | null,
    dryRun: boolean
  ): Promise<ImportResult> {
    if (!file || file.length === 0) throw new BadRequestException("Choose an Excel file (.xlsx).");
    const rows = await this.read(file);
    const result: ImportResult = { total: rows.length, valid: 0, saved: 0, applied: false, errors: [] };
    if (rows.length === 0) throw new BadRequestException("The file has no lines to import. Fill the Assignments sheet.");
    if (rows.length > IMPORT_MAX_ROWS) {
      throw new BadRequestException(`The file has ${rows.length} lines. Upload at most ${IMPORT_MAX_ROWS} at a time.`);
    }

    const allShifts = await this.shiftsService.listShifts(organizationId);
    const shiftByName = new Map(allShifts.map((s) => [s.name.trim().toLowerCase(), s.id]));

    const codes = [...new Set(rows.map((r) => r.code).filter(Boolean))];
    const people = codes.length
      ? await this.db
          .select({ id: employees.id, code: employees.employee_code, pin: employees.device_pin })
          .from(employees)
          .where(
            and(
              eq(employees.organization_id, organizationId),
              sql`${employees.status} != 'TERMINATED'`,
              inIds(employees.branch_id, branchScope),
              or(inArray(employees.employee_code, codes), inArray(employees.device_pin, codes))
            )
          )
      : [];
    const byCode = new Map<string, string>();
    for (const p of people) byCode.set(p.pin, p.id);
    for (const p of people) byCode.set(p.code, p.id); // an employee code wins over a user ID

    type Valid = { row: number; employeeId: string; shiftId: string; start: string; end: string | null };
    const valid: Valid[] = [];
    for (const r of rows) {
      const problems: string[] = [];
      const employeeId = byCode.get(r.code);
      if (!r.code) problems.push("Employee ID is empty");
      else if (!employeeId) problems.push(`No active employee "${r.code}" that you can assign`);
      const shiftId = shiftByName.get(r.shift.trim().toLowerCase());
      if (!r.shift) problems.push("Shift is empty");
      else if (!shiftId) problems.push(`No shift named "${r.shift}"`);
      const start = toIsoDate(r.start);
      if (!start) problems.push(r.start ? `Start date "${r.start}" is not a date (use YYYY-MM-DD)` : "Start date is empty");
      const end = r.end ? toIsoDate(r.end) : null;
      if (r.end && !end) problems.push(`End date "${r.end}" is not a date (use YYYY-MM-DD)`);
      if (start && end && end < start) problems.push("End date is before the start date");
      if (problems.length) result.errors.push({ row: r.row, message: problems.join("; ") });
      else valid.push({ row: r.row, employeeId: employeeId!, shiftId: shiftId!, start: start!, end });
    }
    result.valid = valid.length;
    if (dryRun) return result;

    // One assignment call per shift and date range; at most 100 people each.
    const groups = new Map<string, Valid[]>();
    for (const v of valid) {
      const key = `${v.shiftId}|${v.start}|${v.end ?? ""}`;
      groups.set(key, [...(groups.get(key) ?? []), v]);
    }
    for (const list of groups.values()) {
      for (let i = 0; i < list.length; i += CHUNK) {
        const part = list.slice(i, i + CHUNK);
        const assign = (ids: string[]) =>
          this.assignments.create(
            organizationId,
            userId,
            { shiftId: part[0].shiftId, targetType: "EMPLOYEE", targetIds: ids, startDate: part[0].start, endDate: part[0].end },
            branchScope
          );
        const ids = [...new Set(part.map((p) => p.employeeId))];
        try {
          await assign(ids);
          result.saved += ids.length;
        } catch (err) {
          if (!(err instanceof HttpException)) throw err;
          // A batch is all or nothing, so one clash would block the rest: try each person alone to find who it is.
          if (ids.length === 1) {
            for (const p of part) result.errors.push({ row: p.row, message: err.message });
            continue;
          }
          for (const id of ids) {
            const rowsOf = part.filter((p) => p.employeeId === id);
            try {
              await assign([id]);
              result.saved += 1;
            } catch (one) {
              if (!(one instanceof HttpException)) throw one;
              for (const p of rowsOf) result.errors.push({ row: p.row, message: one.message });
            }
          }
        }
      }
    }
    result.applied = true;
    result.errors.sort((a, b) => a.row - b.row);
    return result;
  }

  /** Reads the first sheet: the header is row 1, every non-empty line after it is one assignment. */
  private async read(file: Buffer): Promise<ParsedRow[]> {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(file as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException("Could not read the file. Upload an Excel file (.xlsx), ideally from the template.");
    }
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new BadRequestException("The file has no sheet.");
    const out: ParsedRow[] = [];
    sheet.eachRow({ includeEmpty: false }, (row, number) => {
      if (number === 1) return;
      const parsed: ParsedRow = {
        row: number,
        code: cellText(row.getCell(1).value),
        shift: cellText(row.getCell(2).value),
        start: cellText(row.getCell(3).value),
        end: cellText(row.getCell(4).value) || null,
      };
      if (parsed.code || parsed.shift || parsed.start || parsed.end) out.push(parsed);
    });
    return out;
  }
}
