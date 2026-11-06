import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import {
  schedule_assignments,
  departments,
  employee_groups,
  employee_group_members,
  employees,
  organizations,
  shifts,
  time_tables,
  eq,
  and,
  asc,
  desc,
  sql,
} from "@biometric/db";
import {
  dateRangesOverlap,
  resolveAssignment,
  shiftAppliesOn,
  shiftsCollide,
  shiftWindow,
  weekOfMonth,
  weekdayOf,
  type AssignmentRule,
  type ShiftRule,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { ShiftsService } from "./shifts.service";
import { CreateAssignmentDto, ListAssignmentsQueryDto } from "./dto";

const OPTIONS_LIMIT = 20;

/** "%term%" for ILIKE, with LIKE wildcards in the term escaped. Null when there is nothing to search. */
const likePattern = (term?: string): string | null => {
  const t = term?.trim();
  return t ? `%${t.replace(/[\\%_]/g, "\\$&")}%` : null;
};

type ShiftRow = Awaited<ReturnType<ShiftsService["listShifts"]>>[number];

const isRealDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

const ruleOf = (s: ShiftRow): ShiftRule => ({
  periodType: s.periodType,
  weeks: s.weeks,
  weekdays: s.weekdays,
});

@Injectable()
export class AssignmentsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly shiftsService: ShiftsService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  private targetIdOf(row: typeof schedule_assignments.$inferSelect): string {
    return (row.department_id ?? row.employee_group_id ?? row.employee_id) as string;
  }

  /** Departments and groups for the "assign to" dropdowns. Employees are searched separately. */
  async targets(organizationId: string) {
    const [deps, groups] = await Promise.all([
      this.db
        .select({ id: departments.id, name: departments.name })
        .from(departments)
        .where(eq(departments.organization_id, organizationId))
        .orderBy(asc(departments.name)),
      this.db
        .select({ id: employee_groups.id, name: employee_groups.name })
        .from(employee_groups)
        .where(eq(employee_groups.organization_id, organizationId))
        .orderBy(asc(employee_groups.name)),
    ]);
    return { departments: deps, groups };
  }

  /** Type-ahead employee search: at most 20 matches, optionally limited to one branch. */
  async employeeOptions(organizationId: string, branchScope: string | null, q?: string) {
    const pattern = likePattern(q);
    const rows = await this.db
      .select({
        id: employees.id,
        code: employees.employee_code,
        first: employees.first_name,
        last: employees.last_name,
      })
      .from(employees)
      .where(
        and(
          eq(employees.organization_id, organizationId),
          sql`${employees.status} != 'TERMINATED'`,
          branchScope ? eq(employees.branch_id, branchScope) : undefined,
          pattern
            ? sql`((${employees.first_name} || coalesce(' ' || ${employees.last_name}, '')) ILIKE ${pattern} OR ${employees.employee_code} ILIKE ${pattern})`
            : undefined
        )
      )
      .orderBy(asc(employees.first_name), asc(employees.employee_code))
      .limit(OPTIONS_LIMIT);
    return rows.map((e) => ({ id: e.id, name: `${e.first}${e.last ? " " + e.last : ""} (${e.code})` }));
  }

  /** One page of assignments, newest start first. Names are joined in a single query. */
  async list(organizationId: string, query: ListAssignmentsQueryDto) {
    const targetName = sql<string>`coalesce(${departments.name}, ${employee_groups.name}, ${employees.first_name} || coalesce(' ' || ${employees.last_name}, '') || ' (' || ${employees.employee_code} || ')')`;
    const pattern = likePattern(query.search);
    const where = and(
      eq(schedule_assignments.organization_id, organizationId),
      pattern ? sql`(${shifts.name} ILIKE ${pattern} OR ${targetName} ILIKE ${pattern})` : undefined
    );

    const base = this.db
      .select({
        id: schedule_assignments.id,
        shiftId: schedule_assignments.shift_id,
        shiftName: shifts.name,
        timeTableName: time_tables.name,
        periodType: shifts.period_type,
        targetType: schedule_assignments.target_type,
        targetId: sql<string>`coalesce(${schedule_assignments.department_id}, ${schedule_assignments.employee_group_id}, ${schedule_assignments.employee_id})`,
        targetName,
        startDate: schedule_assignments.start_date,
        endDate: schedule_assignments.end_date,
      })
      .from(schedule_assignments)
      .innerJoin(shifts, eq(shifts.id, schedule_assignments.shift_id))
      .innerJoin(time_tables, eq(time_tables.id, shifts.time_table_id))
      .leftJoin(departments, eq(departments.id, schedule_assignments.department_id))
      .leftJoin(employee_groups, eq(employee_groups.id, schedule_assignments.employee_group_id))
      .leftJoin(employees, eq(employees.id, schedule_assignments.employee_id))
      .where(where);

    const [items, [{ total }]] = await Promise.all([
      base
        .orderBy(desc(schedule_assignments.start_date), asc(schedule_assignments.id))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(schedule_assignments)
        .innerJoin(shifts, eq(shifts.id, schedule_assignments.shift_id))
        .leftJoin(departments, eq(departments.id, schedule_assignments.department_id))
        .leftJoin(employee_groups, eq(employee_groups.id, schedule_assignments.employee_group_id))
        .leftJoin(employees, eq(employees.id, schedule_assignments.employee_id))
        .where(where),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  private async assertTargetExists(
    organizationId: string,
    type: CreateAssignmentDto["targetType"],
    id: string
  ) {
    const table =
      type === "DEPARTMENT" ? departments : type === "GROUP" ? employee_groups : employees;
    const [row] = await this.db
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.id, id), eq(table.organization_id, organizationId)))
      .limit(1);
    if (!row) throw new BadRequestException("Selected target does not exist in this organization.");
    if (type === "EMPLOYEE") {
      const [emp] = await this.db
        .select({ status: employees.status })
        .from(employees)
        .where(eq(employees.id, id))
        .limit(1);
      if (emp?.status === "TERMINATED") {
        throw new BadRequestException("A terminated employee cannot be assigned a shift.");
      }
    }
  }

  async create(organizationId: string, userId: string | null, dto: CreateAssignmentDto) {
    const endDate = dto.endDate || null;
    if (!isRealDate(dto.startDate) || (endDate && !isRealDate(endDate))) {
      throw new BadRequestException("Enter valid dates.");
    }
    if (endDate && endDate < dto.startDate) {
      throw new BadRequestException("End date cannot be before the start date.");
    }

    const shifts = await this.shiftsService.listShifts(organizationId);
    const shift = shifts.find((s) => s.id === dto.shiftId);
    if (!shift) throw new BadRequestException("Selected shift does not exist.");
    await this.assertTargetExists(organizationId, dto.targetType, dto.targetId);

    // Same target, overlapping dates, and shifts that can fall on the same day = conflict.
    const column =
      dto.targetType === "DEPARTMENT"
        ? schedule_assignments.department_id
        : dto.targetType === "GROUP"
        ? schedule_assignments.employee_group_id
        : schedule_assignments.employee_id;
    const existing = await this.db
      .select()
      .from(schedule_assignments)
      .where(
        and(
          eq(schedule_assignments.organization_id, organizationId),
          eq(schedule_assignments.target_type, dto.targetType),
          eq(column, dto.targetId)
        )
      );
    const shiftById = new Map(shifts.map((s) => [s.id, s]));
    for (const e of existing) {
      const other = shiftById.get(e.shift_id);
      if (!other) continue;
      if (
        dateRangesOverlap(dto.startDate, endDate, e.start_date, e.end_date) &&
        shiftsCollide(ruleOf(shift), ruleOf(other))
      ) {
        throw new ConflictException(
          `Conflicts with "${other.name}" (${e.start_date} to ${e.end_date ?? "open ended"}): both would apply on the same days. ` +
            `Change the dates, or remove the existing assignment first.`
        );
      }
    }

    try {
      await this.db.insert(schedule_assignments).values({
        organization_id: organizationId,
        shift_id: dto.shiftId,
        target_type: dto.targetType,
        department_id: dto.targetType === "DEPARTMENT" ? dto.targetId : null,
        employee_group_id: dto.targetType === "GROUP" ? dto.targetId : null,
        employee_id: dto.targetType === "EMPLOYEE" ? dto.targetId : null,
        start_date: dto.startDate,
        end_date: endDate,
        created_by_user_id: userId,
      });
    } catch (err) {
      const e = err as { code?: string; cause?: { code?: string } };
      if ((e.code ?? e.cause?.code) === "23505") {
        throw new ConflictException(
          "This target already has an assignment starting on that date. Pick a different start date."
        );
      }
      throw err;
    }
    return { message: `Shift "${shift.name}" assigned.` };
  }

  async remove(organizationId: string, id: string) {
    const [deleted] = await this.db
      .delete(schedule_assignments)
      .where(
        and(eq(schedule_assignments.id, id), eq(schedule_assignments.organization_id, organizationId))
      )
      .returning({ id: schedule_assignments.id });
    if (!deleted) throw new NotFoundException("Assignment not found in this organization.");
    return { message: "Assignment removed.", id: deleted.id };
  }

  /**
   * "What shift does this person work on this date?" Uses the same shared rules the
   * attendance engine will use, so this is also a way to check a setup.
   */
  async resolve(organizationId: string, employeeId: string, date: string) {
    if (!isRealDate(date)) throw new BadRequestException("Enter a valid date (YYYY-MM-DD).");

    const [emp] = await this.db
      .select({ id: employees.id, departmentId: employees.department_id })
      .from(employees)
      .where(and(eq(employees.id, employeeId), eq(employees.organization_id, organizationId)))
      .limit(1);
    if (!emp) throw new NotFoundException("Employee not found in this organization.");

    const [org] = await this.db
      .select({ tz: organizations.default_timezone })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);
    const timeZone = org?.tz || "Asia/Dubai";

    const [memberships, rows, shifts] = await Promise.all([
      this.db
        .select({ groupId: employee_group_members.employee_group_id })
        .from(employee_group_members)
        .where(eq(employee_group_members.employee_id, employeeId)),
      this.db
        .select()
        .from(schedule_assignments)
        .where(eq(schedule_assignments.organization_id, organizationId)),
      this.shiftsService.listShifts(organizationId),
    ]);
    const shiftById = new Map(shifts.map((s) => [s.id, s]));
    const rules: AssignmentRule[] = rows.map((r) => ({
      id: r.id,
      shiftId: r.shift_id,
      targetType: r.target_type,
      targetId: this.targetIdOf(r),
      startDate: r.start_date,
      endDate: r.end_date,
    }));

    const match = resolveAssignment(
      rules,
      {
        employeeId,
        departmentId: emp.departmentId,
        groupIds: memberships.map((m) => m.groupId),
      },
      date,
      (a, d) => {
        const s = shiftById.get(a.shiftId);
        return !!s && shiftAppliesOn(ruleOf(s), d);
      }
    );

    const base = { date, weekday: weekdayOf(date), weekOfMonth: weekOfMonth(date), timeZone };
    const shift = match ? shiftById.get(match.shiftId) : undefined;
    if (!match || !shift) return { ...base, shift: null };

    const w = shiftWindow(date, shift, timeZone);
    return {
      ...base,
      shift: {
        id: shift.id,
        name: shift.name,
        timeTableName: shift.timeTableName,
        startTime: shift.startTime,
        endTime: shift.endTime,
        crossesMidnight: shift.crossesMidnight,
        assignedVia: match.targetType,
        startsAt: w.start.toISOString(),
        endsAt: w.end.toISOString(),
      },
    };
  }
}
