import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { audit_logs, employees, payroll_entries, payroll_entry_receipts, and, asc, desc, eq, sql } from "@biometric/db";
import {
  MAX_ATTACHMENTS_PER_REQUEST,
  MAX_ATTACHMENT_BYTES,
  attachmentType,
  entryMonths,
  entryProblem,
  safeFileName,
  type PayrollEntryKind,
  type PayrollEntryPage,
  type PayrollReceipt,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { employeeWhere } from "../../common/scope/scope-filter";
import { PayrollService, type PayrollActor } from "./payroll.service";
import { assertMonthsOpen, finalMonths, lockPayroll, markMonthsChanged, type PayrollTx } from "./payroll-months";
import type { PayrollEntryQueryDto, SavePayrollEntryDto } from "./dto";

const E = payroll_entries;
const F = payroll_entry_receipts;
const DEFAULT_PAGE_SIZE = 25;

export interface UploadedReceipt {
  originalname: string;
  buffer: Buffer;
  size: number;
}

/**
 * One-off pay: extras, salary advances and reimbursements (with receipts). Reading and changing follow
 * the person's data access (outside it: 404); nobody but a Company Admin changes their own. A change that
 * reaches a finalised month is refused; one that reaches a draft marks it to be calculated again.
 * The activity log never holds amounts.
 */
@Injectable()
export class PayrollEntriesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly payroll: PayrollService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async list(organizationId: string, actor: PayrollActor, q: PayrollEntryQueryDto): Promise<PayrollEntryPage> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? DEFAULT_PAGE_SIZE;
    const search = q.search?.trim();
    const where = and(
      eq(E.organization_id, organizationId),
      eq(employees.organization_id, organizationId),
      employeeWhere(actor.scope),
      q.month ? eq(E.month, q.month) : undefined,
      q.kind ? eq(E.kind, q.kind) : undefined,
      q.employeeId ? eq(E.employee_id, q.employeeId) : undefined,
      search
        ? sql`(${E.name} ILIKE ${`%${search}%`} OR ${employees.employee_code} ILIKE ${`%${search}%`} OR concat_ws(' ', ${employees.first_name}, ${employees.last_name}) ILIKE ${`%${search}%`})`
        : undefined
    );
    const [rows, [{ total }], final, { currency }] = await Promise.all([
      this.db
        .select({
          id: E.id,
          employeeId: E.employee_id,
          employeeName: sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`,
          employeeCode: employees.employee_code,
          kind: E.kind,
          effect: E.effect,
          entryName: E.name,
          amount: E.amount,
          month: E.month,
          note: E.note,
          receipts: sql<number>`(select count(*)::int from ${F} where ${F.entry_id} = ${E.id})`,
        })
        .from(E)
        .innerJoin(employees, eq(employees.id, E.employee_id))
        .where(where)
        .orderBy(desc(E.month), asc(employees.first_name), asc(E.created_at))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db.select({ total: sql<number>`count(*)::int` }).from(E).innerJoin(employees, eq(employees.id, E.employee_id)).where(where),
      finalMonths(this.db, organizationId),
      this.payroll.company(organizationId),
    ]);
    return {
      items: rows.map((r) => ({
        ...r,
        kind: r.kind as PayrollEntryKind,
        effect: r.effect as "ADD" | "SUBTRACT",
        locked: entryMonths(r.kind as PayrollEntryKind, r.month).some((m) => final.has(m)),
      })),
      total,
      page,
      pageSize,
      currency,
    };
  }

  async create(organizationId: string, actor: PayrollActor, dto: SavePayrollEntryDto) {
    const values = this.checked(dto);
    await this.payroll.person(organizationId, actor.scope, dto.employeeId);
    this.payroll.assertNotOwn(actor, dto.employeeId);
    return this.db.transaction(async (tx) => {
      await lockPayroll(tx, organizationId);
      const months = entryMonths(values.kind, values.month);
      await assertMonthsOpen(tx, organizationId, months);
      const [row] = await tx
        .insert(E)
        .values({ ...values, organization_id: organizationId, employee_id: dto.employeeId, created_by_user_id: actor.userId })
        .returning({ id: E.id });
      await markMonthsChanged(tx, organizationId, months);
      await this.audit(tx, organizationId, actor, "PAYROLL_ENTRY_ADDED", row.id, { employeeId: dto.employeeId, kind: values.kind, month: values.month });
      return { id: row.id };
    });
  }

  async update(organizationId: string, actor: PayrollActor, entryId: string, dto: SavePayrollEntryDto) {
    const values = this.checked(dto);
    const before = await this.find(organizationId, actor, entryId);
    await this.payroll.person(organizationId, actor.scope, dto.employeeId);
    this.payroll.assertNotOwn(actor, dto.employeeId);
    if (before.kind === "REIMBURSEMENT" && values.kind !== "REIMBURSEMENT" && before.receipts > 0) {
      throw new BadRequestException("Remove the receipts before this stops being a reimbursement.");
    }
    return this.db.transaction(async (tx) => {
      await lockPayroll(tx, organizationId);
      const months = [...new Set([...entryMonths(before.kind, before.month), ...entryMonths(values.kind, values.month)])];
      await assertMonthsOpen(tx, organizationId, months);
      await tx
        .update(E)
        .set({ ...values, employee_id: dto.employeeId, updated_at: new Date() })
        .where(and(eq(E.organization_id, organizationId), eq(E.id, entryId)));
      await markMonthsChanged(tx, organizationId, months);
      await this.audit(tx, organizationId, actor, "PAYROLL_ENTRY_CHANGED", entryId, { employeeId: dto.employeeId, kind: values.kind, month: values.month });
      return { id: entryId };
    });
  }

  async remove(organizationId: string, actor: PayrollActor, entryId: string) {
    const before = await this.find(organizationId, actor, entryId);
    await this.db.transaction(async (tx) => {
      await lockPayroll(tx, organizationId);
      const months = entryMonths(before.kind, before.month);
      await assertMonthsOpen(tx, organizationId, months);
      const gone = await tx.delete(E).where(and(eq(E.organization_id, organizationId), eq(E.id, entryId))).returning({ id: E.id });
      if (!gone.length) throw new NotFoundException("Entry not found.");
      await markMonthsChanged(tx, organizationId, months);
      await this.audit(tx, organizationId, actor, "PAYROLL_ENTRY_REMOVED", entryId, { employeeId: before.employeeId, kind: before.kind, month: before.month });
    });
    return { removed: true };
  }

  async receipts(organizationId: string, actor: PayrollActor, entryId: string): Promise<PayrollReceipt[]> {
    await this.find(organizationId, actor, entryId, false);
    const rows = await this.db
      .select({ id: F.id, fileName: F.file_name, contentType: F.content_type, size: F.size, createdAt: F.created_at })
      .from(F)
      .where(and(eq(F.organization_id, organizationId), eq(F.entry_id, entryId)))
      .orderBy(asc(F.created_at));
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  }

  async addReceipt(organizationId: string, actor: PayrollActor, entryId: string, file: UploadedReceipt | undefined) {
    if (!file?.buffer.length) throw new BadRequestException("Choose a file.");
    if (file.buffer.length > MAX_ATTACHMENT_BYTES) throw new BadRequestException("The file is larger than 5 MB.");
    const contentType = attachmentType(file.buffer);
    if (!contentType) throw new BadRequestException("Only PDF, JPEG and PNG files can be added.");
    const entry = await this.find(organizationId, actor, entryId);
    if (entry.kind !== "REIMBURSEMENT") throw new BadRequestException("Receipts belong to reimbursements.");
    const fileName = safeFileName(Buffer.from(file.originalname, "latin1").toString("utf8"));
    await this.db.transaction(async (tx) => {
      await lockPayroll(tx, organizationId);
      await assertMonthsOpen(tx, organizationId, entryMonths(entry.kind, entry.month));
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(F).where(eq(F.entry_id, entryId));
      if (n >= MAX_ATTACHMENTS_PER_REQUEST) throw new BadRequestException(`A reimbursement can hold ${MAX_ATTACHMENTS_PER_REQUEST} receipts.`);
      const [row] = await tx
        .insert(F)
        .values({
          organization_id: organizationId,
          entry_id: entryId,
          file_name: fileName,
          content_type: contentType,
          size: file.buffer.length,
          data: file.buffer,
          uploaded_by_user_id: actor.userId,
        })
        .returning({ id: F.id });
      await this.audit(tx, organizationId, actor, "PAYROLL_RECEIPT_ADDED", entryId, { receiptId: row.id, fileName });
    });
    return this.receipts(organizationId, actor, entryId);
  }

  async receipt(organizationId: string, actor: PayrollActor, entryId: string, receiptId: string) {
    await this.find(organizationId, actor, entryId, false);
    const [row] = await this.db
      .select({ fileName: F.file_name, contentType: F.content_type, data: F.data })
      .from(F)
      .where(and(eq(F.organization_id, organizationId), eq(F.entry_id, entryId), eq(F.id, receiptId)));
    if (!row) throw new NotFoundException("Receipt not found.");
    return row;
  }

  async removeReceipt(organizationId: string, actor: PayrollActor, entryId: string, receiptId: string) {
    const entry = await this.find(organizationId, actor, entryId);
    await this.db.transaction(async (tx) => {
      await lockPayroll(tx, organizationId);
      await assertMonthsOpen(tx, organizationId, entryMonths(entry.kind, entry.month));
      const [gone] = await tx
        .delete(F)
        .where(and(eq(F.organization_id, organizationId), eq(F.entry_id, entryId), eq(F.id, receiptId)))
        .returning({ fileName: F.file_name });
      if (!gone) throw new NotFoundException("Receipt not found.");
      await this.audit(tx, organizationId, actor, "PAYROLL_RECEIPT_REMOVED", entryId, { receiptId, fileName: gone.fileName });
    });
    return this.receipts(organizationId, actor, entryId);
  }

  private checked(dto: SavePayrollEntryDto) {
    const problem = entryProblem(dto);
    if (problem) throw new BadRequestException(problem);
    return { kind: dto.kind, month: dto.month, name: dto.name.trim(), effect: dto.effect, amount: dto.amount, note: dto.note?.trim() || null };
  }

  /** The entry, only when its employee is in the person's data access; `change` also refuses one's own. */
  private async find(organizationId: string, actor: PayrollActor, entryId: string, change = true) {
    const [row] = await this.db
      .select({
        employeeId: E.employee_id,
        kind: E.kind,
        month: E.month,
        receipts: sql<number>`(select count(*)::int from ${F} where ${F.entry_id} = ${E.id})`,
      })
      .from(E)
      .innerJoin(employees, eq(employees.id, E.employee_id))
      .where(and(eq(E.organization_id, organizationId), eq(E.id, entryId), employeeWhere(actor.scope)));
    if (!row) throw new NotFoundException("Entry not found.");
    if (change) this.payroll.assertNotOwn(actor, row.employeeId);
    return { ...row, kind: row.kind as PayrollEntryKind };
  }

  private async audit(tx: PayrollTx, organizationId: string, actor: PayrollActor, action: string, entryId: string, details: Record<string, unknown>) {
    await tx.insert(audit_logs).values({
      organization_id: organizationId,
      user_id: actor.userId,
      action,
      entity: "payroll_entries",
      entity_id: entryId,
      details,
    });
  }
}
