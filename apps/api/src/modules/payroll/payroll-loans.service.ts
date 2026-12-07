import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { audit_logs, employees, payroll_loan_skips, payroll_loans, and, asc, desc, eq, inArray, sql, type PayrollLoanRow } from "@biometric/db";
import {
  currencyDecimals,
  isPayrollMonth,
  loanChangedMonths,
  loanMonths,
  loanProblem,
  loanSchedule,
  type PayrollLoanInput,
  type PayrollLoanPage,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { employeeWhere } from "../../common/scope/scope-filter";
import { PayrollService, type PayrollActor } from "./payroll.service";
import { assertMonthsOpen, finalMonths, lockPayroll, markMonthsChanged, type PayrollTx } from "./payroll-months";
import type { PayrollLoanQueryDto, SavePayrollLoanDto } from "./dto";

const LN = payroll_loans;
const SK = payroll_loan_skips;
const DEFAULT_PAGE_SIZE = 25;

type LoanRow = PayrollLoanRow;

/**
 * Loans: paid with the loan month's salary when chosen, then taken back in instalments from the next
 * month. A skipped month moves the rest one month later; closing stops the instalments from a month.
 * A change is refused when it alters a finalised month (`loanChangedMonths`), so a loan already being
 * repaid can still be closed or have a coming month skipped. The activity log never holds amounts.
 */
@Injectable()
export class PayrollLoansService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly payroll: PayrollService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async list(organizationId: string, actor: PayrollActor, q: PayrollLoanQueryDto): Promise<PayrollLoanPage> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? DEFAULT_PAGE_SIZE;
    const search = q.search?.trim();
    const where = and(
      eq(LN.organization_id, organizationId),
      eq(employees.organization_id, organizationId),
      employeeWhere(actor.scope),
      q.employeeId ? eq(LN.employee_id, q.employeeId) : undefined,
      search
        ? sql`(${LN.name} ILIKE ${`%${search}%`} OR ${employees.employee_code} ILIKE ${`%${search}%`} OR concat_ws(' ', ${employees.first_name}, ${employees.last_name}) ILIKE ${`%${search}%`})`
        : undefined
    );
    const { currency } = await this.payroll.company(organizationId);
    const decimals = currencyDecimals(currency);
    const [rows, final] = await Promise.all([
      this.db
        .select({ loan: LN, employeeName: sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`, employeeCode: employees.employee_code })
        .from(LN)
        .innerJoin(employees, eq(employees.id, LN.employee_id))
        .where(where)
        .orderBy(desc(LN.loan_month), asc(employees.first_name), asc(LN.created_at)),
      finalMonths(this.db, organizationId),
    ]);
    const skips = await this.skipsOf(rows.map((r) => r.loan.id));
    const items = rows
      .map(({ loan, employeeName, employeeCode }) => {
        const input = toInput(loan, skips.get(loan.id) ?? []);
        const schedule = loanSchedule(input, decimals).map((i) => ({ ...i, finalised: final.has(i.month) }));
        const repaidUnits = schedule.filter((i) => i.finalised).reduce((s, i) => s + Math.round(Number(i.amount) * 10 ** decimals), 0);
        return {
          id: loan.id,
          employeeId: loan.employee_id,
          employeeName,
          employeeCode,
          name: loan.name,
          amount: loan.amount,
          loanMonth: loan.loan_month,
          instalments: loan.instalments,
          instalmentAmount: loan.instalment_amount,
          payWithSalary: loan.pay_with_salary,
          closedFrom: loan.closed_from,
          note: loan.note,
          skips: [...input.skips],
          schedule,
          repaid: (repaidUnits / 10 ** decimals).toFixed(decimals),
          locked: loanMonths(input, decimals).some((m) => final.has(m)),
          open: schedule.some((i) => !i.finalised),
        };
      })
      .filter((l) => q.all || l.open);
    return {
      items: items.slice((page - 1) * pageSize, page * pageSize).map(({ open: _open, ...l }) => l),
      total: items.length,
      page,
      pageSize,
      currency,
    };
  }

  async create(organizationId: string, actor: PayrollActor, dto: SavePayrollLoanDto) {
    const values = this.checked(dto);
    await this.payroll.person(organizationId, actor.scope, dto.employeeId);
    this.payroll.assertNotOwn(actor, dto.employeeId);
    const decimals = await this.decimals(organizationId);
    return this.db.transaction(async (tx) => {
      await lockPayroll(tx, organizationId);
      const [row] = await tx
        .insert(LN)
        .values({ ...values, organization_id: organizationId, employee_id: dto.employeeId, created_by_user_id: actor.userId })
        .returning();
      await this.applied(tx, organizationId, null, toInput(row, []), decimals);
      await this.audit(tx, organizationId, actor, "PAYROLL_LOAN_ADDED", row.id, { employeeId: dto.employeeId, loanMonth: row.loan_month, instalments: row.instalments });
      return { id: row.id };
    });
  }

  async update(organizationId: string, actor: PayrollActor, loanId: string, dto: SavePayrollLoanDto) {
    const values = this.checked(dto);
    await this.payroll.person(organizationId, actor.scope, dto.employeeId);
    this.payroll.assertNotOwn(actor, dto.employeeId);
    const decimals = await this.decimals(organizationId);
    return this.db.transaction(async (tx) => {
      await lockPayroll(tx, organizationId);
      const { row, skips } = await this.find(tx, organizationId, actor, loanId);
      if (row.employee_id !== dto.employeeId && (await this.hasFinalMonth(tx, organizationId, toInput(row, skips), decimals))) {
        throw new ConflictException("Part of this loan is in a finalised month, so it cannot move to someone else.");
      }
      const [after] = await tx
        .update(LN)
        .set({ ...values, employee_id: dto.employeeId, updated_at: new Date() })
        .where(and(eq(LN.organization_id, organizationId), eq(LN.id, loanId)))
        .returning();
      await this.applied(tx, organizationId, toInput(row, skips), toInput(after, skips), decimals);
      await this.audit(tx, organizationId, actor, "PAYROLL_LOAN_CHANGED", loanId, { employeeId: dto.employeeId, loanMonth: after.loan_month, instalments: after.instalments });
      return { id: loanId };
    });
  }

  async remove(organizationId: string, actor: PayrollActor, loanId: string) {
    const decimals = await this.decimals(organizationId);
    await this.db.transaction(async (tx) => {
      await lockPayroll(tx, organizationId);
      const { row, skips } = await this.find(tx, organizationId, actor, loanId);
      await this.applied(tx, organizationId, toInput(row, skips), null, decimals);
      await tx.delete(LN).where(and(eq(LN.organization_id, organizationId), eq(LN.id, loanId)));
      await this.audit(tx, organizationId, actor, "PAYROLL_LOAN_REMOVED", loanId, { employeeId: row.employee_id });
    });
    return { removed: true };
  }

  async skip(organizationId: string, actor: PayrollActor, loanId: string, month: string, on: boolean) {
    if (!isPayrollMonth(month)) throw new BadRequestException("Choose a month.");
    const decimals = await this.decimals(organizationId);
    await this.db.transaction(async (tx) => {
      await lockPayroll(tx, organizationId);
      const { row, skips } = await this.find(tx, organizationId, actor, loanId);
      const before = toInput(row, skips);
      if (on && !loanSchedule(before, decimals).some((i) => i.month === month)) {
        throw new BadRequestException("This loan has no instalment in that month.");
      }
      if (!on && !skips.includes(month)) throw new NotFoundException("That month is not skipped.");
      const after = toInput(row, on ? [...skips, month] : skips.filter((m) => m !== month));
      await this.applied(tx, organizationId, before, after, decimals);
      if (on) await tx.insert(SK).values({ loan_id: loanId, month, organization_id: organizationId, created_by_user_id: actor.userId });
      else await tx.delete(SK).where(and(eq(SK.loan_id, loanId), eq(SK.month, month)));
      await this.audit(tx, organizationId, actor, on ? "PAYROLL_INSTALMENT_SKIPPED" : "PAYROLL_INSTALMENT_UNSKIPPED", loanId, { employeeId: row.employee_id, month });
    });
    return { skipped: on };
  }

  /** No instalments from `month` on (null: open again). */
  async close(organizationId: string, actor: PayrollActor, loanId: string, month: string | null) {
    if (month !== null && !isPayrollMonth(month)) throw new BadRequestException("Choose a month.");
    const decimals = await this.decimals(organizationId);
    await this.db.transaction(async (tx) => {
      await lockPayroll(tx, organizationId);
      const { row, skips } = await this.find(tx, organizationId, actor, loanId);
      const before = toInput(row, skips);
      await this.applied(tx, organizationId, before, { ...before, closedFrom: month }, decimals);
      await tx.update(LN).set({ closed_from: month, updated_at: new Date() }).where(eq(LN.id, loanId));
      await this.audit(tx, organizationId, actor, month ? "PAYROLL_LOAN_CLOSED" : "PAYROLL_LOAN_REOPENED", loanId, { employeeId: row.employee_id, month });
    });
    return { closedFrom: month };
  }

  private checked(dto: SavePayrollLoanDto) {
    const problem = loanProblem(dto);
    if (problem) throw new BadRequestException(problem);
    return {
      name: dto.name.trim(),
      amount: dto.amount,
      loan_month: dto.loanMonth,
      instalments: dto.instalments,
      instalment_amount: dto.instalmentAmount,
      pay_with_salary: dto.payWithSalary,
      note: dto.note?.trim() || null,
    };
  }

  /** Refuses a change that alters a finalised month, and marks the drafts it alters. */
  private async applied(tx: PayrollTx, organizationId: string, before: PayrollLoanInput | null, after: PayrollLoanInput | null, decimals: number) {
    const months = loanChangedMonths(before, after, decimals);
    await assertMonthsOpen(tx, organizationId, months);
    await markMonthsChanged(tx, organizationId, months);
  }

  private async hasFinalMonth(tx: PayrollTx, organizationId: string, loan: PayrollLoanInput, decimals: number) {
    const final = await finalMonths(tx, organizationId);
    return loanMonths(loan, decimals).some((m) => final.has(m));
  }

  private async decimals(organizationId: string) {
    return currencyDecimals((await this.payroll.company(organizationId)).currency);
  }

  /** The loan (locked for the change), only when its employee is in reach and is not oneself. */
  private async find(tx: PayrollTx, organizationId: string, actor: PayrollActor, loanId: string) {
    const [found] = await tx
      .select({ row: LN })
      .from(LN)
      .innerJoin(employees, eq(employees.id, LN.employee_id))
      .where(and(eq(LN.organization_id, organizationId), eq(LN.id, loanId), employeeWhere(actor.scope)))
      .for("update", { of: LN });
    if (!found) throw new NotFoundException("Loan not found.");
    this.payroll.assertNotOwn(actor, found.row.employee_id);
    const skips = await tx.select({ month: SK.month }).from(SK).where(eq(SK.loan_id, loanId));
    return { row: found.row, skips: skips.map((s) => s.month) };
  }

  private async skipsOf(loanIds: string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (!loanIds.length) return map;
    const rows = await this.db.select({ loanId: SK.loan_id, month: SK.month }).from(SK).where(inArray(SK.loan_id, loanIds));
    for (const r of rows) map.set(r.loanId, [...(map.get(r.loanId) ?? []), r.month]);
    return map;
  }

  private async audit(tx: PayrollTx, organizationId: string, actor: PayrollActor, action: string, loanId: string, details: Record<string, unknown>) {
    await tx.insert(audit_logs).values({
      organization_id: organizationId,
      user_id: actor.userId,
      action,
      entity: "payroll_loans",
      entity_id: loanId,
      details,
    });
  }
}

export function toInput(row: LoanRow, skips: readonly string[]): PayrollLoanInput {
  return {
    id: row.id,
    name: row.name,
    amount: row.amount,
    loanMonth: row.loan_month,
    instalments: row.instalments,
    instalmentAmount: row.instalment_amount,
    payWithSalary: row.pay_with_salary,
    closedFrom: row.closed_from,
    skips,
  };
}
