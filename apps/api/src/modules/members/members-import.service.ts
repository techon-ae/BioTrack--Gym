import { HttpException, Injectable } from "@nestjs/common";
import ExcelJS from "exceljs";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import {
  audit_logs,
  branches,
  departments,
  designation_branches,
  designation_departments,
  designations,
  members,
  organizations,
  and,
  asc,
  eq,
} from "@biometric/db";
import { memberInScope, pinProblem, suggestPin, type ResolvedScope } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { readFirstSheet, toIsoDate } from "../../common/excel/excel-cells";
import { MembersService } from "./members.service";
import { CreateMemberDto } from "./dto";

export const MEMBER_IMPORT_MAX_ROWS = 1000;

const COLUMNS = ["code", "pin", "firstName", "lastName", "branch", "department", "designation", "email", "phone", "joinDate"] as const;
type Column = (typeof COLUMNS)[number];

const HEADERS: Record<Column, { title: string; width: number }> = {
  code: { title: "Member code", width: 18 },
  pin: { title: "User ID (optional)", width: 18 },
  firstName: { title: "First name", width: 20 },
  lastName: { title: "Last name", width: 20 },
  branch: { title: "Branch", width: 24 },
  department: { title: "Department (optional)", width: 24 },
  designation: { title: "Designation (optional)", width: 24 },
  email: { title: "Email (optional)", width: 28 },
  phone: { title: "Phone (optional)", width: 18 },
  joinDate: { title: "Join date (optional)", width: 20 },
};

export interface MemberImportResult {
  /** Rows with data in the file. */
  total: number;
  /** Rows that passed the checks. */
  valid: number;
  /** Members added (0 when only checking). */
  saved: number;
  applied: boolean;
  errors: { row: number; message: string }[];
}

const key = (text: string) => text.trim().toLowerCase();

/**
 * Adds members from an Excel file: one line per person. Every line is checked first (names of branch,
 * department and designation, codes and user IDs already in use, the person's data access, the plan limit);
 * each good line is then added through the normal registration, so all its rules apply. Existing members
 * are never changed.
 */
@Injectable()
export class MembersImportService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly membersService: MembersService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  private async structure(organizationId: string) {
    const [branchRows, departmentRows, designationRows, inDepartment, inBranch] = await Promise.all([
      this.db
        .select({ id: branches.id, name: branches.name })
        .from(branches)
        .where(and(eq(branches.organization_id, organizationId), eq(branches.is_active, true)))
        .orderBy(asc(branches.name)),
      this.db
        .select({ id: departments.id, name: departments.name, branchId: departments.branch_id })
        .from(departments)
        .where(and(eq(departments.organization_id, organizationId), eq(departments.is_active, true)))
        .orderBy(asc(departments.name)),
      this.db
        .select({ id: designations.id, name: designations.name })
        .from(designations)
        .where(and(eq(designations.organization_id, organizationId), eq(designations.is_active, true)))
        .orderBy(asc(designations.name)),
      this.db
        .select({ designationId: designation_departments.designation_id, departmentId: designation_departments.department_id })
        .from(designation_departments)
        .innerJoin(designations, eq(designation_departments.designation_id, designations.id))
        .where(eq(designations.organization_id, organizationId)),
      this.db
        .select({ designationId: designation_branches.designation_id, branchId: designation_branches.branch_id })
        .from(designation_branches)
        .innerJoin(designations, eq(designation_branches.designation_id, designations.id))
        .where(eq(designations.organization_id, organizationId)),
    ]);
    return {
      branchRows,
      departmentRows,
      designationRows,
      departmentLinks: new Set(inDepartment.map((l) => `${l.designationId}|${l.departmentId}`)),
      branchLinks: new Set(inBranch.map((l) => `${l.designationId}|${l.branchId}`)),
    };
  }

  /** A blank workbook with the columns, one example line and the names to copy from. */
  async template(organizationId: string, scope: ResolvedScope): Promise<Buffer> {
    const s = await this.structure(organizationId);
    const allowed = s.departmentRows.filter((d) => memberInScope(scope, { branchId: d.branchId, departmentId: d.id, groupIds: [] }));
    const branchName = new Map(s.branchRows.map((b) => [b.id, b.name]));
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Members", { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = COLUMNS.map((c) => ({ header: HEADERS[c].title, key: c, width: HEADERS[c].width }));
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach((column) => (column.numFmt = "@")); // keep codes and dates as typed
    sheet.addRow({
      code: "EMP-001",
      pin: "",
      firstName: "Sara",
      lastName: "Ali",
      branch: branchName.get(allowed[0]?.branchId ?? "") ?? "Main",
      department: "",
      joinDate: "2026-01-15",
    });

    const help = workbook.addWorksheet("How to fill");
    help.columns = [{ width: 36 }, { width: 36 }];
    const bold = (values: string[]) => (help.addRow(values).font = { bold: true });
    bold(["One line per person. Delete the example line before you upload."]);
    for (const line of [
      "Member code: your own code for the person. It must be new.",
      "User ID: the ID on the biometric machine. Leave empty to get the next free number.",
      "Branch: the exact name listed below. Department: leave empty to put the person in the branch's Unassigned department.",
      "Designation: optional, and needs a Department: the exact names listed below.",
      "Join date: YYYY-MM-DD, for example 2026-01-15.",
      "Members already in the app are not changed.",
      "",
    ]) help.addRow([line]);
    bold(["Branch", "Department"]);
    for (const d of allowed) help.addRow([branchName.get(d.branchId) ?? "", d.name]);
    help.addRow([]);
    bold(["Designation"]);
    for (const d of s.designationRows) help.addRow([d.name]);
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async import(
    organizationId: string,
    userId: string,
    scope: ResolvedScope,
    file: Buffer | undefined,
    dryRun: boolean
  ): Promise<MemberImportResult> {
    const rows = await readFirstSheet(file, COLUMNS, MEMBER_IMPORT_MAX_ROWS);
    const { valid, errors } = await this.check(organizationId, scope, rows);
    const result: MemberImportResult = { total: rows.length, valid: valid.length, saved: 0, applied: false, errors };
    if (dryRun) return result;

    for (const { row, dto } of valid) {
      try {
        await this.membersService.createMember(organizationId, dto);
        result.saved += 1;
      } catch (err) {
        if (!(err instanceof HttpException)) throw err;
        result.errors.push({ row, message: err.message });
      }
    }
    result.applied = true;
    result.errors.sort((a, b) => a.row - b.row);
    await this.db.insert(audit_logs).values({
      organization_id: organizationId,
      user_id: userId,
      action: "MEMBERS_IMPORTED",
      entity: "members",
      details: { lines: result.total, added: result.saved, failed: result.errors.length },
    });
    return result;
  }

  private async check(organizationId: string, scope: ResolvedScope, rows: (Record<Column, string> & { row: number })[]) {
    const s = await this.structure(organizationId);
    const existing = await this.db
      .select({ code: members.member_code, pin: members.device_pin, status: members.status })
      .from(members)
      .where(eq(members.organization_id, organizationId));
    const [org] = await this.db
      .select({ max: organizations.max_members })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    let free = (org?.max ?? Infinity) - existing.filter((e) => e.status === "ACTIVE").length;

    const usedCodes = new Set(existing.map((e) => key(e.code)));
    const heldPins = new Set(existing.filter((e) => e.status !== "TERMINATED").map((e) => e.pin));
    // Every number in the company or the file is skipped when a user ID is chosen automatically.
    const knownPins = [...existing.map((e) => e.pin), ...rows.map((r) => r.pin).filter(Boolean)];
    const branchByName = new Map(s.branchRows.map((b) => [key(b.name), b.id]));
    const departmentByName = new Map(s.departmentRows.map((d) => [`${d.branchId}|${key(d.name)}`, d.id]));
    const designationByName = new Map(s.designationRows.map((d) => [key(d.name), d.id]));

    const valid: { row: number; dto: CreateMemberDto }[] = [];
    const errors: { row: number; message: string }[] = [];
    for (const r of rows) {
      const problems: string[] = [];
      if (!r.code) problems.push("Member code is empty");
      else if (usedCodes.has(key(r.code))) problems.push(`Member code "${r.code}" is already used`);
      if (!r.firstName) problems.push("First name is empty");

      const pin = r.pin || suggestPin(knownPins);
      const pinError = pinProblem(pin);
      if (pinError) problems.push(pinError);
      else if (heldPins.has(pin)) problems.push(`User ID "${pin}" is already used`);

      const branchId = branchByName.get(key(r.branch));
      if (!r.branch) problems.push("Branch is empty");
      else if (!branchId) problems.push(`No branch named "${r.branch}"`);
      const departmentId = branchId ? departmentByName.get(`${branchId}|${key(r.department)}`) : undefined;
      // No department named: registration puts the person in the branch's "Unassigned" one.
      if (r.department && branchId && !departmentId) problems.push(`Branch "${r.branch}" has no department "${r.department}"`);
      if (branchId && (departmentId || !r.department) && !memberInScope(scope, { branchId, departmentId: departmentId ?? "", groupIds: [] })) {
        problems.push(r.department ? "This department is outside your access" : "Your access covers only some departments: name one in the Department column");
      }
      if (r.designation && !r.department) problems.push("A designation needs a department: fill the Department column");
      const designationId = r.designation ? designationByName.get(key(r.designation)) : undefined;
      if (r.designation && !designationId) problems.push(`No designation named "${r.designation}"`);
      if (designationId && departmentId && !s.departmentLinks.has(`${designationId}|${departmentId}`)) {
        problems.push(`Designation "${r.designation}" is not linked to department "${r.department}"`);
      }
      if (designationId && branchId && !s.branchLinks.has(`${designationId}|${branchId}`)) {
        problems.push(`Designation "${r.designation}" is not linked to branch "${r.branch}"`);
      }
      const joinDate = r.joinDate ? toIsoDate(r.joinDate) : null;
      if (r.joinDate && !joinDate) problems.push(`Join date "${r.joinDate}" is not a date (use YYYY-MM-DD)`);

      const dto = plainToInstance(CreateMemberDto, {
        memberCode: r.code,
        devicePin: pin,
        firstName: r.firstName,
        lastName: r.lastName || undefined,
        email: r.email || undefined,
        phone: r.phone || undefined,
        branchId,
        departmentId,
        designationId,
        joinDate: joinDate ?? undefined,
      });
      // The form's own field rules (lengths, email). Missing names are reported above in plainer words.
      if (problems.length === 0) {
        for (const failure of await validate(dto)) problems.push(...Object.values(failure.constraints ?? {}));
      }
      if (problems.length === 0 && free <= 0) problems.push("Your plan's member limit is reached");

      if (problems.length) {
        errors.push({ row: r.row, message: problems.join("; ") });
        continue;
      }
      free -= 1;
      usedCodes.add(key(r.code));
      heldPins.add(pin);
      knownPins.push(pin);
      valid.push({ row: r.row, dto });
    }
    return { valid, errors };
  }
}
