import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  audit_logs,
  branches,
  departments,
  employee_formulas,
  employee_payment_details,
  employee_salaries,
  employees,
  organizations,
  users,
  and,
  asc,
  desc,
  eq,
  inArray,
  sql,
} from "@biometric/db";
import {
  Role,
  accountNumberProblem,
  currencyProblem,
  localDateOf,
  normalizeAccountNumber,
  salaryAmountProblem,
  salaryDateProblem,
  salaryOn,
  type EmployeePayroll,
  type PaymentDetails,
  type PaymentMethod,
  type PayrollEmployeePage,
  type ResolvedScope,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { getJwtSecret } from "../../common/config/jwt-secret";
import { assertCompanyWide, employeeWhere } from "../../common/scope/scope-filter";
import { open, seal } from "../../common/utils/secret-box";
import { pgCode } from "../../common/pg-error";
import type { AddSalaryDto, PayrollListQueryDto, SavePaymentDto } from "./dto";

const DEFAULT_PAGE_SIZE = 25;

/** Who is asking: whose data they see, whether they may change payroll, and which record is their own. */
export interface PayrollActor {
  userId: string;
  role: string;
  employeeId: string | null;
  scope: ResolvedScope;
  canUpdate: boolean;
}

/** Nobody but a Company Admin changes their own pay. */
export const isOwnRecord = (actor: PayrollActor, employeeId: string): boolean =>
  actor.role !== Role.COMPANY_ADMIN && actor.employeeId === employeeId;

/**
 * Salaries and how people are paid. Everything follows the person's data access. Nobody but a
 * Company Admin changes their own record, and audit entries never hold amounts or account numbers,
 * since the activity log is read by people without the payroll right.
 */
@Injectable()
export class PayrollService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly config: ConfigService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async list(organizationId: string, actor: PayrollActor, q: PayrollListQueryDto): Promise<PayrollEmployeePage> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? DEFAULT_PAGE_SIZE;
    const search = q.search?.trim();
    const { currency, today } = await this.company(organizationId);
    const people = await this.db
      .select({
        id: employees.id,
        name: sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`,
        code: employees.employee_code,
        endDate: employees.end_date,
        branchName: branches.name,
        departmentName: departments.name,
        method: employee_payment_details.method,
        total: sql<number>`count(*) OVER ()::int`,
      })
      .from(employees)
      .leftJoin(branches, eq(branches.id, employees.branch_id))
      .leftJoin(departments, eq(departments.id, employees.department_id))
      .leftJoin(employee_payment_details, eq(employee_payment_details.employee_id, employees.id))
      .where(
        and(
          eq(employees.organization_id, organizationId),
          employeeWhere(actor.scope),
          search
            ? sql`(concat_ws(' ', ${employees.first_name}, ${employees.last_name}) ILIKE ${`%${search}%`} OR ${employees.employee_code} ILIKE ${`%${search}%`})`
            : undefined
        )
      )
      .orderBy(asc(employees.first_name), asc(employees.last_name), asc(employees.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    const salaries = people.length
      ? await this.db
          .select({ employeeId: employee_salaries.employee_id, amount: employee_salaries.amount, effectiveFrom: employee_salaries.effective_from })
          .from(employee_salaries)
          .where(
            and(
              eq(employee_salaries.organization_id, organizationId),
              inArray(employee_salaries.employee_id, people.map((p) => p.id))
            )
          )
          .orderBy(asc(employee_salaries.effective_from))
      : [];
    const chosen = people.length
      ? await this.db
          .select({ employeeId: employee_formulas.employee_id, formulaId: employee_formulas.formula_id })
          .from(employee_formulas)
          .where(
            and(
              eq(employee_formulas.organization_id, organizationId),
              inArray(employee_formulas.employee_id, people.map((p) => p.id))
            )
          )
      : [];

    return {
      items: people.map((p) => {
        const own = salaries.filter((s) => s.employeeId === p.id);
        const shown = salaryOn(own, today) ?? own[0] ?? null;
        return {
          employeeId: p.id,
          name: p.name,
          code: p.code,
          branchName: p.branchName,
          departmentName: p.departmentName,
          endDate: p.endDate,
          amount: shown?.amount ?? null,
          effectiveFrom: shown?.effectiveFrom ?? null,
          paymentMethod: (p.method as PaymentMethod | null) ?? null,
          formulaIds: chosen.filter((c) => c.employeeId === p.id).map((c) => c.formulaId),
        };
      }),
      total: people[0]?.total ?? 0,
      page,
      pageSize,
      currency,
      canChangeCurrency: actor.canUpdate && actor.scope.kind === "ALL" && !(await this.hasSalaries(organizationId)),
      today,
    };
  }

  async employee(organizationId: string, actor: PayrollActor, employeeId: string): Promise<EmployeePayroll> {
    const person = await this.person(organizationId, actor.scope, employeeId);
    const salaries = await this.db
      .select({
        id: employee_salaries.id,
        effectiveFrom: employee_salaries.effective_from,
        amount: employee_salaries.amount,
        addedBy: users.email,
        createdAt: employee_salaries.created_at,
      })
      .from(employee_salaries)
      .leftJoin(users, eq(users.id, employee_salaries.created_by_user_id))
      .where(and(eq(employee_salaries.organization_id, organizationId), eq(employee_salaries.employee_id, employeeId)))
      .orderBy(desc(employee_salaries.effective_from));
    const [payment] = await this.db
      .select()
      .from(employee_payment_details)
      .where(and(eq(employee_payment_details.organization_id, organizationId), eq(employee_payment_details.employee_id, employeeId)));

    return {
      employeeId,
      name: person.name,
      code: person.code,
      salaries: salaries.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() })),
      payment: payment ? this.toPayment(payment, actor.canUpdate) : null,
      canChange: !isOwnRecord(actor, employeeId),
    };
  }

  async addSalary(organizationId: string, actor: PayrollActor, employeeId: string, dto: AddSalaryDto) {
    this.assertNotOwn(actor, employeeId);
    const problem = salaryAmountProblem(dto.amount) ?? salaryDateProblem(dto.effectiveFrom);
    if (problem) throw new BadRequestException(problem);
    await this.person(organizationId, actor.scope, employeeId);
    try {
      return await this.db.transaction(async (tx) => {
        const [row] = await tx
          .insert(employee_salaries)
          .values({
            organization_id: organizationId,
            employee_id: employeeId,
            effective_from: dto.effectiveFrom,
            amount: dto.amount,
            created_by_user_id: actor.userId,
          })
          .returning({ id: employee_salaries.id });
        await tx.insert(audit_logs).values({
          organization_id: organizationId,
          user_id: actor.userId,
          action: "SALARY_ADDED",
          entity: "employee_salaries",
          entity_id: row.id,
          details: { employeeId, effectiveFrom: dto.effectiveFrom },
        });
        return { id: row.id };
      });
    } catch (err) {
      if (pgCode(err) === "23505") {
        throw new ConflictException("There is already a salary starting on this date. Remove it first to replace it.");
      }
      throw err;
    }
  }

  async removeSalary(organizationId: string, actor: PayrollActor, salaryId: string) {
    const [row] = await this.db
      .select({ employeeId: employee_salaries.employee_id, effectiveFrom: employee_salaries.effective_from })
      .from(employee_salaries)
      .where(and(eq(employee_salaries.organization_id, organizationId), eq(employee_salaries.id, salaryId)));
    if (!row) throw new NotFoundException("Salary not found.");
    // Out of reach answers the same as missing.
    await this.person(organizationId, actor.scope, row.employeeId);
    this.assertNotOwn(actor, row.employeeId);
    await this.db.transaction(async (tx) => {
      const gone = await tx
        .delete(employee_salaries)
        .where(and(eq(employee_salaries.organization_id, organizationId), eq(employee_salaries.id, salaryId)))
        .returning({ id: employee_salaries.id });
      if (!gone.length) throw new NotFoundException("Salary not found.");
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actor.userId,
        action: "SALARY_REMOVED",
        entity: "employee_salaries",
        entity_id: salaryId,
        details: { employeeId: row.employeeId, effectiveFrom: row.effectiveFrom },
      });
    });
    return { removed: true };
  }

  async savePayment(organizationId: string, actor: PayrollActor, employeeId: string, dto: SavePaymentDto) {
    this.assertNotOwn(actor, employeeId);
    await this.person(organizationId, actor.scope, employeeId);
    const [before] = await this.db
      .select({ sealed: employee_payment_details.account_number_sealed, last4: employee_payment_details.account_last4 })
      .from(employee_payment_details)
      .where(and(eq(employee_payment_details.organization_id, organizationId), eq(employee_payment_details.employee_id, employeeId)));

    const values = {
      method: dto.method,
      bank_name: null as string | null,
      account_holder: null as string | null,
      account_number_sealed: null as string | null,
      account_last4: null as string | null,
      updated_by_user_id: actor.userId,
      updated_at: new Date(),
    };
    if (dto.method === "BANK_TRANSFER") {
      if (!dto.bankName || !dto.accountHolder) throw new BadRequestException("Enter the bank name and the account holder.");
      const number = dto.accountNumber ? normalizeAccountNumber(dto.accountNumber) : "";
      if (number) {
        const problem = accountNumberProblem(number);
        if (problem) throw new BadRequestException(problem);
      } else if (!before?.sealed) {
        throw new BadRequestException("Enter the account number or IBAN.");
      }
      values.bank_name = dto.bankName;
      values.account_holder = dto.accountHolder;
      values.account_number_sealed = number ? seal(this.secrets()[0], number) : before!.sealed;
      values.account_last4 = number ? number.slice(-4) : before!.last4;
    }

    await this.db.transaction(async (tx) => {
      await tx
        .insert(employee_payment_details)
        .values({ organization_id: organizationId, employee_id: employeeId, ...values })
        .onConflictDoUpdate({ target: employee_payment_details.employee_id, set: values });
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actor.userId,
        action: "PAYMENT_DETAILS_SAVED",
        entity: "employee_payment_details",
        entity_id: employeeId,
        details: { employeeId, method: dto.method, accountNumberChanged: Boolean(dto.method === "BANK_TRANSFER" && dto.accountNumber) },
      });
    });
    return { saved: true };
  }

  async saveCurrency(organizationId: string, actor: PayrollActor, currency: string) {
    assertCompanyWide(actor.scope, "change the payroll currency");
    const code = currency.toUpperCase();
    const problem = currencyProblem(code);
    if (problem) throw new BadRequestException(problem);
    if (await this.hasSalaries(organizationId)) {
      throw new ConflictException("Salaries are already saved in this currency. Remove them before changing it.");
    }
    await this.db.transaction(async (tx) => {
      await tx.update(organizations).set({ payroll_currency: code }).where(eq(organizations.id, organizationId));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actor.userId,
        action: "PAYROLL_CURRENCY_CHANGED",
        entity: "organizations",
        entity_id: organizationId,
        details: { currency: code },
      });
    });
    return { currency: code };
  }

  /** The payroll currency and today's date in the company's time zone. */
  async company(organizationId: string) {
    const [org] = await this.db
      .select({ payroll: organizations.payroll_currency, billing: organizations.currency, timeZone: organizations.default_timezone })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    if (!org) throw new NotFoundException("Company not found.");
    return { currency: org.payroll ?? org.billing, today: localDateOf(new Date(), org.timeZone || "Asia/Dubai") };
  }

  private async hasSalaries(organizationId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: employee_salaries.id })
      .from(employee_salaries)
      .where(eq(employee_salaries.organization_id, organizationId))
      .limit(1);
    return rows.length > 0;
  }

  /** The employee, only when inside the person's data access. */
  private async person(organizationId: string, scope: ResolvedScope, employeeId: string) {
    const [person] = await this.db
      .select({
        name: sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`,
        code: employees.employee_code,
      })
      .from(employees)
      .where(and(eq(employees.organization_id, organizationId), eq(employees.id, employeeId), employeeWhere(scope)));
    if (!person) throw new NotFoundException("Employee not found.");
    return person;
  }

  private assertNotOwn(actor: PayrollActor, employeeId: string) {
    if (isOwnRecord(actor, employeeId)) {
      throw new ForbiddenException("You cannot change your own salary or payment details. Ask someone else with this right.");
    }
  }

  private toPayment(row: typeof employee_payment_details.$inferSelect, full: boolean): PaymentDetails {
    return {
      method: row.method as PaymentMethod,
      bankName: row.bank_name,
      accountHolder: row.account_holder,
      accountNumber: full && row.account_number_sealed ? this.unseal(row.account_number_sealed) : null,
      accountLast4: row.account_last4,
    };
  }

  private secrets(): string[] {
    const own = this.config.get<string>("SECRETS_KEY");
    const jwt = getJwtSecret(this.config);
    return own ? [own, jwt] : [jwt];
  }

  /** Null when the server secret changed since it was saved: the number then has to be entered again. */
  private unseal(sealed: string): string | null {
    for (const key of this.secrets()) {
      try {
        return open(key, sealed);
      } catch {
        // Try the next key.
      }
    }
    return null;
  }
}
