import { BadRequestException, ConflictException, Injectable, NotFoundException, ForbiddenException } from "@nestjs/common";
import {
  audit_logs,
  branches,
  daily_attendances,
  departments,
  employees,
  leave_adjustments,
  leave_policies,
  leave_types,
  requests,
  and,
  asc,
  eq,
  inArray,
  sql,
} from "@biometric/db";
import {
  LEAVE_TYPES,
  balanceFor,
  localDateOf,
  leaveTypeNameProblem,
  toHalfDays,
  trackedTypes,
  validateAdjustment,
  validateAllowance,
  type CustomLeaveType,
  type LeaveBalance,
  type LeaveBalancePage,
  type LeaveBalanceRow,
  type LeavePolicy,
  type LeaveType,
  type ResolvedScope,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertCompanyWide, employeeWhere } from "../../common/scope/scope-filter";
import type { CreateLeaveAdjustmentDto, LeaveBalanceQueryDto, LeavePolicyItemDto } from "./dto";

const DEFAULT_PAGE_SIZE = 25;
type Usage = { adjusted: number; taken: number; pending: number };

/**
 * Leave allowances (one number of days per leave type and year, given on 1 January, a share of it
 * for joiners and leavers), HR adjustments, and each person's balance: allowance + adjustments - taken.
 */
@Injectable()
export class LeaveService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  async policies(organizationId: string): Promise<LeavePolicy[]> {
    const rows = await this.db
      .select({ leaveType: leave_policies.leave_type, days: leave_policies.days_per_year })
      .from(leave_policies)
      .where(eq(leave_policies.organization_id, organizationId));
    const byType = new Map(rows.map((r) => [r.leaveType, r.days === null ? null : Number(r.days)]));
    return (await this.activeTypes(organizationId)).map((leaveType) => ({ leaveType, daysPerYear: byType.get(leaveType) ?? null }));
  }

  /** The company's own leave types, switched-off ones included. */
  async customTypes(organizationId: string): Promise<CustomLeaveType[]> {
    return this.db
      .select({ id: leave_types.id, name: leave_types.name, isActive: leave_types.is_active })
      .from(leave_types)
      .where(eq(leave_types.organization_id, organizationId))
      .orderBy(asc(leave_types.name));
  }

  /** What new leave can be: the built-in types, then the company's active ones. */
  async activeTypes(organizationId: string): Promise<LeaveType[]> {
    const own = await this.customTypes(organizationId);
    return [...LEAVE_TYPES, ...own.filter((t) => t.isActive).map((t) => t.name)];
  }

  async createType(organizationId: string, scope: ResolvedScope, userId: string, name: string): Promise<CustomLeaveType[]> {
    assertCompanyWide(scope, "add leave types");
    const own = await this.customTypes(organizationId);
    const problem = leaveTypeNameProblem(name, own.map((t) => t.name));
    if (problem) throw new BadRequestException(problem);
    try {
      await this.db.transaction(async (tx) => {
        const [row] = await tx
          .insert(leave_types)
          .values({ organization_id: organizationId, name: name.trim() })
          .returning({ id: leave_types.id });
        await tx.insert(audit_logs).values({
          organization_id: organizationId,
          user_id: userId,
          action: "LEAVE_TYPE_ADDED",
          entity: "leave_types",
          entity_id: row.id,
          details: { name: name.trim() },
        });
      });
    } catch (err) {
      const e = err as { code?: string; cause?: { code?: string } };
      if ((e.code ?? e.cause?.code) === "23505") throw new ConflictException("There is already a leave type with this name.");
      throw err;
    }
    return this.customTypes(organizationId);
  }

  async setTypeActive(organizationId: string, scope: ResolvedScope, userId: string, id: string, isActive: boolean): Promise<CustomLeaveType[]> {
    assertCompanyWide(scope, "change leave types");
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(leave_types)
        .set({ is_active: isActive })
        .where(and(eq(leave_types.organization_id, organizationId), eq(leave_types.id, id)))
        .returning({ name: leave_types.name });
      if (!row) throw new NotFoundException("Leave type not found.");
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: userId,
        action: "LEAVE_TYPE_CHANGED",
        entity: "leave_types",
        entity_id: id,
        details: { name: row.name, isActive },
      });
    });
    return this.customTypes(organizationId);
  }

  private async assertTypes(organizationId: string, types: string[]) {
    const known = new Set(await this.activeTypes(organizationId));
    const unknown = types.find((t) => !known.has(t));
    if (unknown) throw new BadRequestException(`"${unknown}" is not a leave type.`);
  }

  /** Saves the allowances (company-wide only). Types left out are unchanged. */
  async savePolicies(organizationId: string, scope: ResolvedScope, userId: string, items: LeavePolicyItemDto[]) {
    assertCompanyWide(scope, "change leave allowances");
    for (const item of items) {
      const problem = validateAllowance(item.daysPerYear ?? null);
      if (problem) throw new BadRequestException(problem);
    }
    await this.assertTypes(organizationId, items.map((i) => i.leaveType));
    await this.db.transaction(async (tx) => {
      for (const item of items) {
        const days = item.daysPerYear == null ? null : String(item.daysPerYear);
        await tx
          .insert(leave_policies)
          .values({ organization_id: organizationId, leave_type: item.leaveType, days_per_year: days })
          .onConflictDoUpdate({
            target: [leave_policies.organization_id, leave_policies.leave_type],
            set: { days_per_year: days, updated_at: new Date() },
          });
      }
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: userId,
        action: "LEAVE_ALLOWANCES_UPDATED",
        entity: "leave_policies",
        details: { items },
      });
    });
    return this.policies(organizationId);
  }

  /** Balances of the people in reach for one year, a page at a time. */
  async balances(organizationId: string, scope: ResolvedScope, q: LeaveBalanceQueryDto): Promise<LeaveBalancePage> {
    const year = q.year ?? (await this.thisYear(organizationId));
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? DEFAULT_PAGE_SIZE;
    const search = q.search?.trim();
    const where = and(
      eq(employees.organization_id, organizationId),
      employeeWhere(scope),
      // Employed at some point in the year.
      sql`(${employees.join_date} IS NULL OR ${employees.join_date} <= make_date(${year}, 12, 31))`,
      sql`(${employees.end_date} IS NULL OR ${employees.end_date} >= make_date(${year}, 1, 1))`,
      q.departmentId ? eq(employees.department_id, q.departmentId) : undefined,
      search
        ? sql`(concat_ws(' ', ${employees.first_name}, ${employees.last_name}) ILIKE ${`%${search}%`} OR ${employees.employee_code} ILIKE ${`%${search}%`})`
        : undefined
    );
    const people = await this.db
      .select({
        id: employees.id,
        name: sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`,
        code: employees.employee_code,
        joinDate: employees.join_date,
        endDate: employees.end_date,
        branchName: branches.name,
        departmentName: departments.name,
        total: sql<number>`count(*) OVER ()::int`,
      })
      .from(employees)
      .leftJoin(branches, eq(branches.id, employees.branch_id))
      .leftJoin(departments, eq(departments.id, employees.department_id))
      .where(where)
      .orderBy(asc(employees.first_name), asc(employees.last_name), asc(employees.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    const policies = await this.policies(organizationId);
    const usage = await this.usage(organizationId, year, people.map((p) => p.id));
    const items: LeaveBalanceRow[] = people.map((p) => ({
      employeeId: p.id,
      employeeName: p.name,
      employeeCode: p.code,
      branchName: p.branchName,
      departmentName: p.departmentName,
      balances: this.rowBalances(policies, year, p, usage.get(p.id)),
    }));
    return { year, items, total: people[0]?.total ?? 0, page, pageSize };
  }

  /** The signed-in employee's own balance. */
  async mine(organizationId: string, employeeId: string | null, year?: number): Promise<{ year: number; balances: LeaveBalance[] }> {
    if (!employeeId) throw new NotFoundException("Your account is not linked to an employee.");
    const y = year ?? (await this.thisYear(organizationId));
    const [person] = await this.db
      .select({ id: employees.id, joinDate: employees.join_date, endDate: employees.end_date })
      .from(employees)
      .where(and(eq(employees.organization_id, organizationId), eq(employees.id, employeeId)));
    if (!person) throw new NotFoundException("Employee not found.");
    const usage = await this.usage(organizationId, y, [person.id]);
    return { year: y, balances: this.rowBalances(await this.policies(organizationId), y, person, usage.get(person.id)) };
  }

  /** Adds (or takes away) days for one person, type and year. Writes the audit log too. */
  async adjust(
    organizationId: string,
    scope: ResolvedScope,
    actor: { userId: string; employeeId?: string | null },
    dto: CreateLeaveAdjustmentDto
  ) {
    // Like requests: nobody decides about their own leave.
    if (actor.employeeId && actor.employeeId === dto.employeeId) {
      throw new ForbiddenException("You cannot change your own leave balance. Ask someone else with this right.");
    }
    const problem = validateAdjustment(dto.days);
    if (problem) throw new BadRequestException(problem);
    const reason = dto.reason.trim();
    if (!reason) throw new BadRequestException("Enter the reason");
    const [person] = await this.db
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.organization_id, organizationId), eq(employees.id, dto.employeeId), employeeWhere(scope)));
    if (!person) throw new NotFoundException("Employee not found.");
    await this.assertTypes(organizationId, [dto.leaveType]);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(leave_adjustments)
        .values({
          organization_id: organizationId,
          employee_id: dto.employeeId,
          leave_type: dto.leaveType,
          year: dto.year,
          days: String(toHalfDays(dto.days)),
          reason,
          created_by_user_id: actor.userId,
        })
        .returning({ id: leave_adjustments.id });
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actor.userId,
        action: "LEAVE_BALANCE_ADJUSTED",
        entity: "leave_adjustments",
        entity_id: row.id,
        details: { employeeId: dto.employeeId, leaveType: dto.leaveType, year: dto.year, days: dto.days, reason },
      });
      return { id: row.id };
    });
  }

  /** Adjustments of one person and year, newest first. */
  async adjustments(organizationId: string, scope: ResolvedScope, employeeId: string, year: number) {
    return this.db
      .select({
        id: leave_adjustments.id,
        leaveType: leave_adjustments.leave_type,
        days: sql<number>`${leave_adjustments.days}::float`,
        reason: leave_adjustments.reason,
        byName: sql<string | null>`(select coalesce(u.email, u.username) from users u where u.id = ${leave_adjustments.created_by_user_id})`,
        createdAt: leave_adjustments.created_at,
      })
      .from(leave_adjustments)
      .innerJoin(employees, eq(employees.id, leave_adjustments.employee_id))
      .where(
        and(
          eq(leave_adjustments.organization_id, organizationId),
          eq(leave_adjustments.employee_id, employeeId),
          eq(leave_adjustments.year, year),
          employeeWhere(scope)
        )
      )
      .orderBy(sql`${leave_adjustments.created_at} DESC`)
      .limit(200);
  }

  private rowBalances(
    policies: LeavePolicy[],
    year: number,
    person: { joinDate: string | null; endDate: string | null },
    usage: Map<LeaveType, Usage> | undefined
  ): LeaveBalance[] {
    // Types with an allowance first, then any other type with days taken or adjusted (switched-off ones too).
    const tracked = new Set([...trackedTypes(policies), ...(usage?.keys() ?? [])]);
    const byType = new Map(policies.map((p) => [p.leaveType, p]));
    return [...tracked].map((leaveType) => ({
      leaveType,
      ...balanceFor(byType.get(leaveType), year, person, usage?.get(leaveType) ?? { adjusted: 0, taken: 0, pending: 0 }),
    }));
  }

  /** Days taken (saved LEAVE days), pending (calendar days of waiting requests) and adjusted, per person and type. */
  private async usage(organizationId: string, year: number, ids: string[]): Promise<Map<string, Map<LeaveType, Usage>>> {
    const result = new Map<string, Map<LeaveType, Usage>>();
    if (ids.length === 0) return result;
    const add = (employeeId: string, type: string | null, key: keyof Usage, value: number) => {
      if (!type) return;
      let byType = result.get(employeeId);
      if (!byType) result.set(employeeId, (byType = new Map()));
      const u = byType.get(type) ?? { adjusted: 0, taken: 0, pending: 0 };
      u[key] = toHalfDays(u[key] + value);
      byType.set(type, u);
    };
    const yearStart = sql`make_date(${year}, 1, 1)`;
    const nextYear = sql`make_date(${year + 1}, 1, 1)`;

    const [taken, pending, adjusted] = await Promise.all([
      this.db
        .select({ employeeId: daily_attendances.employee_id, type: requests.leave_type, days: sql<number>`count(*)::int` })
        .from(daily_attendances)
        .innerJoin(requests, eq(requests.id, daily_attendances.leave_request_id))
        .where(
          and(
            eq(daily_attendances.organization_id, organizationId),
            inArray(daily_attendances.employee_id, ids),
            eq(daily_attendances.status, "LEAVE"),
            sql`${daily_attendances.work_date} >= ${yearStart} AND ${daily_attendances.work_date} < ${nextYear}`
          )
        )
        .groupBy(daily_attendances.employee_id, requests.leave_type),
      this.db
        .select({
          employeeId: requests.employee_id,
          type: requests.leave_type,
          days: sql<number>`sum(greatest(0,
            least(((${requests.end_at} AT TIME ZONE ${branches.timezone})::date), ${nextYear}) -
            greatest(((${requests.start_at} AT TIME ZONE ${branches.timezone})::date), ${yearStart})))::int`,
        })
        .from(requests)
        .innerJoin(employees, eq(employees.id, requests.employee_id))
        .innerJoin(branches, eq(branches.id, employees.branch_id))
        .where(
          and(
            eq(requests.organization_id, organizationId),
            inArray(requests.employee_id, ids),
            eq(requests.type, "LEAVE"),
            eq(requests.status, "PENDING")
          )
        )
        .groupBy(requests.employee_id, requests.leave_type),
      this.db
        .select({ employeeId: leave_adjustments.employee_id, type: leave_adjustments.leave_type, days: sql<number>`sum(${leave_adjustments.days})::float` })
        .from(leave_adjustments)
        .where(and(eq(leave_adjustments.organization_id, organizationId), inArray(leave_adjustments.employee_id, ids), eq(leave_adjustments.year, year)))
        .groupBy(leave_adjustments.employee_id, leave_adjustments.leave_type),
    ]);
    for (const r of taken) add(r.employeeId, r.type, "taken", Number(r.days));
    for (const r of pending) add(r.employeeId, r.type, "pending", Number(r.days));
    for (const r of adjusted) add(r.employeeId, r.type, "adjusted", Number(r.days));
    return result;
  }

  private async thisYear(organizationId: string): Promise<number> {
    const result = await this.db.execute(sql`SELECT default_timezone AS tz FROM organizations WHERE id = ${organizationId}`);
    const tz = (result.rows[0] as { tz?: string } | undefined)?.tz || "Asia/Dubai";
    return Number(localDateOf(new Date(), tz).slice(0, 4));
  }
}
