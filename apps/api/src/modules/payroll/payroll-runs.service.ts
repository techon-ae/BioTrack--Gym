import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  audit_logs,
  branches,
  departments,
  employee_formulas,
  employee_salaries,
  employees,
  payroll_entries,
  payroll_formulas,
  payroll_loan_skips,
  payroll_loans,
  payroll_run_lines,
  payroll_runs,
  and,
  asc,
  desc,
  eq,
  sql,
} from "@biometric/db";
import {
  NO_ATTENDANCE,
  addMonths,
  calculatePay,
  currencyDecimals,
  entryLines,
  type PayrollEntryInput,
  payrollMonthDates,
  payrollMonthProblem,
  type PayDetails,
  type PayrollFormula,
  type PayrollRunPage,
  type PayrollRunPerson,
  type PayrollRunStatus,
  type PayrollRunSummary,
  type ResolvedScope,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertCompanyWide, employeeWhere } from "../../common/scope/scope-filter";
import { payrollAttendance } from "./payroll-attendance";
import { PayrollService, type PayrollActor } from "./payroll.service";
import type { PayrollRunQueryDto } from "./dto";
import { toInput } from "./payroll-loans.service";

const DEFAULT_PAGE_SIZE = 25;
/** Three years of months is more than the list needs to show. */
const MAX_RUNS = 36;
const INSERT_BATCH = 500;

const R = payroll_runs;
const L = payroll_run_lines;

type Tx = Parameters<Parameters<DatabaseService["db"]["transaction"]>[0]>[0];

/**
 * Monthly payroll. A month is calculated into a draft, which can be calculated again, and finalised
 * once nothing is wrong with it. Each line keeps its own copy of what it was worked out from.
 * Changing a run needs the whole company in view; reading one shows only the people in reach.
 */
@Injectable()
export class PayrollRunsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly payroll: PayrollService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  list(organizationId: string, scope: ResolvedScope): Promise<PayrollRunSummary[]> {
    return this.summaries(organizationId, scope);
  }

  async run(organizationId: string, scope: ResolvedScope, runId: string, q: PayrollRunQueryDto): Promise<PayrollRunPage> {
    const [run] = await this.summaries(organizationId, scope, runId);
    if (!run) throw new NotFoundException("Payroll not found.");
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? DEFAULT_PAGE_SIZE;
    const search = q.search?.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
    const rows = await this.db
      .select({ line: L, total: sql<number>`count(*) OVER ()::int` })
      .from(L)
      .innerJoin(employees, eq(employees.id, L.employee_id))
      .where(
        and(
          eq(L.organization_id, organizationId),
          eq(L.run_id, runId),
          employeeWhere(scope),
          search ? sql`(${L.employee_name} ILIKE ${`%${search}%`} OR ${L.employee_code} ILIKE ${`%${search}%`})` : undefined,
          q.attention ? sql`(jsonb_array_length(${L.problems}) > 0 OR jsonb_array_length(${L.warnings}) > 0)` : undefined
        )
      )
      .orderBy(asc(L.employee_name), asc(L.employee_code))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const [stored] = await this.db
      .select({ leftOut: R.left_out })
      .from(R)
      .where(and(eq(R.organization_id, organizationId), eq(R.id, runId)));

    return {
      run,
      items: rows.map(({ line }) => ({
        employeeId: line.employee_id,
        name: line.employee_name,
        code: line.employee_code,
        branchName: line.branch_name,
        departmentName: line.department_name,
        basic: line.basic,
        additions: line.additions,
        deductions: line.deductions,
        net: line.net,
        problems: line.problems as string[],
        warnings: line.warnings as string[],
        details: line.details as PayDetails,
      })),
      total: rows[0]?.total ?? 0,
      page,
      pageSize,
      leftOut: scope.kind === "ALL" ? ((stored?.leftOut ?? []) as PayrollRunPerson[]) : [],
    };
  }

  /** Works a month out and saves it as a draft, replacing an earlier draft of the same month. */
  async calculate(organizationId: string, actor: PayrollActor, month: string): Promise<{ id: string }> {
    assertCompanyWide(actor.scope, "calculate payroll");
    const { currency, today } = await this.payroll.company(organizationId);
    const problem = payrollMonthProblem(month, today);
    if (problem) throw new BadRequestException(problem);
    const { lines, leftOut } = await this.workOut(organizationId, actor.scope, month, currency);
    if (!lines.length) throw new BadRequestException("Nobody employed in this month has a salary. Add salaries first.");

    return this.locked(organizationId, async (tx) => {
      const [existing] = await tx
        .select({ id: R.id, status: R.status })
        .from(R)
        .where(and(eq(R.organization_id, organizationId), eq(R.month, month)));
      if (existing?.status === "FINAL") throw new ConflictException("This month is finalised. Reopen it to calculate it again.");
      const values = {
        currency,
        left_out: leftOut,
        calculated_at: new Date(),
        calculated_by_user_id: actor.userId,
        inputs_changed_at: null,
      };
      const id = existing
        ? existing.id
        : (
            await tx
              .insert(R)
              .values({ organization_id: organizationId, month, status: "DRAFT", ...values })
              .returning({ id: R.id })
          )[0].id;
      if (existing) {
        await tx.update(R).set(values).where(eq(R.id, id));
        await tx.delete(L).where(eq(L.run_id, id));
      }
      for (let at = 0; at < lines.length; at += INSERT_BATCH) {
        await tx.insert(L).values(lines.slice(at, at + INSERT_BATCH).map((line) => ({ ...line, run_id: id })));
      }
      await this.audit(tx, organizationId, actor, "PAYROLL_CALCULATED", id, { month, people: lines.length });
      return { id };
    });
  }

  /** `calculatedAt` is what the person was looking at, so a draft calculated since is not finalised unseen. */
  async finalise(organizationId: string, actor: PayrollActor, runId: string, calculatedAt: string) {
    assertCompanyWide(actor.scope, "finalise payroll");
    return this.locked(organizationId, async (tx) => {
      const run = await this.find(tx, organizationId, runId);
      if (run.status === "FINAL") throw new ConflictException("This month is already finalised.");
      if (run.calculatedAt.toISOString() !== calculatedAt) {
        throw new ConflictException("This month was calculated again. Check the new figures, then finalise.");
      }
      if (run.inputsChangedAt) {
        throw new ConflictException("One-off pay of this month changed after it was calculated. Calculate it again, then finalise.");
      }
      const [wrong] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(L)
        .where(and(eq(L.run_id, runId), sql`jsonb_array_length(${L.problems}) > 0`));
      if (wrong.n > 0) {
        throw new ConflictException(`${wrong.n === 1 ? "1 person has" : `${wrong.n} people have`} a problem. Put it right and calculate again.`);
      }
      await tx
        .update(R)
        .set({ status: "FINAL", finalised_at: new Date(), finalised_by_user_id: actor.userId })
        .where(eq(R.id, runId));
      await this.audit(tx, organizationId, actor, "PAYROLL_FINALISED", runId, { month: run.month });
      return { finalised: true };
    });
  }

  /** Company Admin only (the controller says so): a final month goes back to draft. */
  async reopen(organizationId: string, actor: PayrollActor, runId: string) {
    assertCompanyWide(actor.scope, "reopen payroll");
    return this.locked(organizationId, async (tx) => {
      const run = await this.find(tx, organizationId, runId);
      if (run.status !== "FINAL") throw new ConflictException("This month is not finalised.");
      await tx.update(R).set({ status: "DRAFT", finalised_at: null, finalised_by_user_id: null }).where(eq(R.id, runId));
      await this.audit(tx, organizationId, actor, "PAYROLL_REOPENED", runId, { month: run.month });
      return { reopened: true };
    });
  }

  async remove(organizationId: string, actor: PayrollActor, runId: string) {
    assertCompanyWide(actor.scope, "remove payroll");
    return this.locked(organizationId, async (tx) => {
      const run = await this.find(tx, organizationId, runId);
      if (run.status === "FINAL") throw new ConflictException("A finalised month cannot be removed. Reopen it first.");
      await tx.delete(R).where(eq(R.id, runId));
      await this.audit(tx, organizationId, actor, "PAYROLL_DRAFT_REMOVED", runId, { month: run.month });
      return { removed: true };
    });
  }

  private async workOut(organizationId: string, scope: ResolvedScope, month: string, currency: string) {
    const { from, to } = payrollMonthDates(month);
    const people = await this.db
      .select({
        id: employees.id,
        name: sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`,
        code: employees.employee_code,
        joinDate: employees.join_date,
        endDate: employees.end_date,
        branchName: branches.name,
        departmentName: departments.name,
      })
      .from(employees)
      .leftJoin(branches, eq(branches.id, employees.branch_id))
      .leftJoin(departments, eq(departments.id, employees.department_id))
      .where(
        and(
          eq(employees.organization_id, organizationId),
          sql`(${employees.join_date} IS NULL OR ${employees.join_date} <= ${to})`,
          sql`(${employees.end_date} IS NULL OR ${employees.end_date} >= ${from})`,
          // Ended with no last day on record: there is no telling which days to pay.
          sql`NOT (${employees.status} = 'TERMINATED' AND ${employees.end_date} IS NULL)`
        )
      )
      .orderBy(asc(employees.first_name), asc(employees.last_name), asc(employees.id));

    const salaries = await this.db
      .select({
        employeeId: employee_salaries.employee_id,
        effectiveFrom: employee_salaries.effective_from,
        amount: employee_salaries.amount,
      })
      .from(employee_salaries)
      .where(and(eq(employee_salaries.organization_id, organizationId), sql`${employee_salaries.effective_from} <= ${to}`));
    const chosen = await this.db
      .select({
        employeeId: employee_formulas.employee_id,
        id: payroll_formulas.id,
        name: payroll_formulas.name,
        kind: payroll_formulas.kind,
        effect: payroll_formulas.effect,
        leaveType: payroll_formulas.leave_type,
        expression: payroll_formulas.expression,
        remarks: payroll_formulas.remarks,
      })
      .from(employee_formulas)
      .innerJoin(payroll_formulas, eq(payroll_formulas.id, employee_formulas.formula_id))
      .where(eq(employee_formulas.organization_id, organizationId))
      .orderBy(asc(payroll_formulas.kind), asc(payroll_formulas.name));
    const attendance = await payrollAttendance(this.db, organizationId, scope, from, to);
    const extrasOf = await this.oneOffPay(organizationId, month, currencyDecimals(currency));

    const salariesOf = groupByEmployee(salaries);
    const formulasOf = groupByEmployee(chosen);
    const leftOut: PayrollRunPerson[] = [];
    const lines: Omit<typeof L.$inferInsert, "run_id">[] = [];
    for (const person of people) {
      const result = calculatePay({
        month,
        joinDate: person.joinDate,
        endDate: person.endDate,
        salaries: salariesOf.get(person.id) ?? [],
        formulas: (formulasOf.get(person.id) ?? []) as unknown as PayrollFormula[],
        attendance: attendance.get(person.id) ?? NO_ATTENDANCE,
        currency,
        extras: extrasOf(person.id),
      });
      if (!result) {
        leftOut.push({ employeeId: person.id, name: person.name, code: person.code });
        continue;
      }
      lines.push({
        organization_id: organizationId,
        employee_id: person.id,
        employee_name: person.name,
        employee_code: person.code,
        branch_name: person.branchName,
        department_name: person.departmentName,
        basic: result.basic,
        additions: result.additions,
        deductions: result.deductions,
        net: result.net,
        problems: result.problems,
        warnings: result.warnings,
        details: result.details,
      });
    }
    return { lines, leftOut };
  }

  /** One-off pay of the month per person: this month's entries, last month's advances and the loans. */
  private async oneOffPay(organizationId: string, month: string, decimals: number) {
    const [entries, loans] = await Promise.all([
      this.db
        .select({
          employeeId: payroll_entries.employee_id,
          id: payroll_entries.id,
          kind: payroll_entries.kind,
          name: payroll_entries.name,
          effect: payroll_entries.effect,
          amount: payroll_entries.amount,
          month: payroll_entries.month,
        })
        .from(payroll_entries)
        .where(
          and(
            eq(payroll_entries.organization_id, organizationId),
            sql`(${payroll_entries.month} = ${month} OR (${payroll_entries.month} = ${addMonths(month, -1)} AND ${payroll_entries.kind} = 'ADVANCE'))`
          )
        )
        .orderBy(asc(payroll_entries.created_at)),
      this.db
        .select({ loan: payroll_loans, skips: sql<string[]>`coalesce((select array_agg(s.month) from ${payroll_loan_skips} s where s.loan_id = ${payroll_loans.id}), '{}')` })
        .from(payroll_loans)
        .where(and(eq(payroll_loans.organization_id, organizationId), sql`${payroll_loans.loan_month} <= ${month}`))
        .orderBy(asc(payroll_loans.created_at)),
    ]);
    const entriesOf = groupByEmployee(entries);
    const loansOf = groupByEmployee(loans.map((l) => ({ employeeId: l.loan.employee_id, input: toInput(l.loan, l.skips) })));
    return (employeeId: string) =>
      entryLines(
        month,
        (entriesOf.get(employeeId) ?? []) as unknown as PayrollEntryInput[],
        (loansOf.get(employeeId) ?? []).map((l) => l.input),
        decimals
      );
  }

  /** Newest month first, with totals over the people the viewer may see. */
  private async summaries(organizationId: string, scope: ResolvedScope, runId?: string): Promise<PayrollRunSummary[]> {
    const runs = await this.db
      .select()
      .from(R)
      .where(and(eq(R.organization_id, organizationId), runId ? eq(R.id, runId) : undefined))
      .orderBy(desc(R.month))
      .limit(MAX_RUNS);
    const totals = await this.db
      .select({
        runId: L.run_id,
        people: sql<number>`count(*)::int`,
        withProblems: sql<number>`(count(*) FILTER (WHERE jsonb_array_length(${L.problems}) > 0))::int`,
        basic: sql<string>`sum(${L.basic})::text`,
        additions: sql<string>`sum(${L.additions})::text`,
        deductions: sql<string>`sum(${L.deductions})::text`,
        net: sql<string>`sum(${L.net})::text`,
      })
      .from(L)
      .innerJoin(employees, eq(employees.id, L.employee_id))
      .where(and(eq(L.organization_id, organizationId), runId ? eq(L.run_id, runId) : undefined, employeeWhere(scope)))
      .groupBy(L.run_id);

    const byRun = new Map(totals.map((t) => [t.runId, t]));
    return runs.map((r) => {
      const t = byRun.get(r.id);
      return {
        id: r.id,
        month: r.month,
        status: r.status as PayrollRunStatus,
        currency: r.currency,
        people: t?.people ?? 0,
        withProblems: t?.withProblems ?? 0,
        basic: t?.basic ?? "0",
        additions: t?.additions ?? "0",
        deductions: t?.deductions ?? "0",
        net: t?.net ?? "0",
        calculatedAt: r.calculated_at.toISOString(),
        inputsChanged: r.inputs_changed_at !== null,
        finalisedAt: r.finalised_at?.toISOString() ?? null,
      };
    });
  }

  /** Calculating, finalising, reopening and removing happen one at a time per company. */
  private locked<T>(organizationId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`payroll-run:${organizationId}`}))`);
      return work(tx);
    });
  }

  private async find(tx: Tx, organizationId: string, runId: string) {
    const [run] = await tx
      .select({ month: R.month, status: R.status, calculatedAt: R.calculated_at, inputsChangedAt: R.inputs_changed_at })
      .from(R)
      .where(and(eq(R.organization_id, organizationId), eq(R.id, runId)));
    if (!run) throw new NotFoundException("Payroll not found.");
    return run;
  }

  // As with the rest of payroll, the activity log never holds amounts.
  private async audit(
    tx: Tx,
    organizationId: string,
    actor: PayrollActor,
    action: string,
    runId: string,
    details: Record<string, unknown>
  ) {
    await tx.insert(audit_logs).values({
      organization_id: organizationId,
      user_id: actor.userId,
      action,
      entity: "payroll_runs",
      entity_id: runId,
      details,
    });
  }
}

function groupByEmployee<T extends { employeeId: string }>(rows: T[]): Map<string, T[]> {
  const result = new Map<string, T[]>();
  for (const row of rows) {
    const found = result.get(row.employeeId);
    if (found) found.push(row);
    else result.set(row.employeeId, [row]);
  }
  return result;
}
