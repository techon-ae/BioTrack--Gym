import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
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
  or,
  asc,
  desc,
  sql,
  inArray,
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
  async targets(organizationId: string, branchScope: string | null) {
    const [deps, groups] = await Promise.all([
      this.db
        .select({ id: departments.id, name: departments.name })
        .from(departments)
        .where(
          and(
            eq(departments.organization_id, organizationId),
            branchScope ? eq(departments.branch_id, branchScope) : undefined
          )
        )
        .orderBy(asc(departments.name)),
      // A group can span branches, so Branch Admins get none.
      branchScope
        ? Promise.resolve([])
        : this.db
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
  async list(organizationId: string, query: ListAssignmentsQueryDto, branchScope: string | null) {
    const targetName = sql<string>`coalesce(${departments.name}, ${employee_groups.name}, ${employees.first_name} || coalesce(' ' || ${employees.last_name}, '') || ' (' || ${employees.employee_code} || ')')`;
    const pattern = likePattern(query.search);
    const where = and(
      eq(schedule_assignments.organization_id, organizationId),
      branchScope
        ? or(eq(departments.branch_id, branchScope), eq(employees.branch_id, branchScope))
        : undefined,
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

  /** Names of the chosen targets, or an error if any is missing, out of scope or not assignable. */
  private async loadTargets(
    organizationId: string,
    type: CreateAssignmentDto["targetType"],
    ids: string[],
    branchScope: string | null
  ): Promise<Map<string, string>> {
    let found: { id: string; name: string }[];
    if (type === "DEPARTMENT") {
      found = await this.db
        .select({ id: departments.id, name: departments.name })
        .from(departments)
        .where(
          and(
            eq(departments.organization_id, organizationId),
            inArray(departments.id, ids),
            branchScope ? eq(departments.branch_id, branchScope) : undefined
          )
        );
    } else if (type === "GROUP") {
      if (branchScope) {
        throw new ForbiddenException(
          "Branch Admins cannot assign shifts to groups, because a group can span branches."
        );
      }
      found = await this.db
        .select({ id: employee_groups.id, name: employee_groups.name })
        .from(employee_groups)
        .where(and(eq(employee_groups.organization_id, organizationId), inArray(employee_groups.id, ids)));
    } else {
      const rows = await this.db
        .select({
          id: employees.id,
          code: employees.employee_code,
          first: employees.first_name,
          last: employees.last_name,
          status: employees.status,
        })
        .from(employees)
        .where(
          and(
            eq(employees.organization_id, organizationId),
            inArray(employees.id, ids),
            branchScope ? eq(employees.branch_id, branchScope) : undefined
          )
        );
      if (rows.some((r) => r.status === "TERMINATED")) {
        throw new BadRequestException("A terminated employee cannot be assigned a shift.");
      }
      found = rows.map((r) => ({
        id: r.id,
        name: `${r.first}${r.last ? " " + r.last : ""} (${r.code})`,
      }));
    }
    if (found.length !== ids.length) {
      throw new BadRequestException(
        "One or more selected targets do not exist in this organization or branch."
      );
    }
    return new Map(found.map((f) => [f.id, f.name]));
  }

  /**
   * Assigns one shift to every chosen target (one row each) in a single insert, so the
   * whole batch is saved or none of it is.
   */
  async create(
    organizationId: string,
    userId: string | null,
    dto: CreateAssignmentDto,
    branchScope: string | null
  ) {
    const endDate = dto.endDate || null;
    if (!isRealDate(dto.startDate) || (endDate && !isRealDate(endDate))) {
      throw new BadRequestException("Enter valid dates.");
    }
    if (endDate && endDate < dto.startDate) {
      throw new BadRequestException("End date cannot be before the start date.");
    }

    const allShifts = await this.shiftsService.listShifts(organizationId);
    const shift = allShifts.find((s) => s.id === dto.shiftId);
    if (!shift) throw new BadRequestException("Selected shift does not exist.");
    const names = await this.loadTargets(organizationId, dto.targetType, dto.targetIds, branchScope);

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
          inArray(column, dto.targetIds)
        )
      );
    const shiftById = new Map(allShifts.map((s) => [s.id, s]));
    for (const e of existing) {
      const other = shiftById.get(e.shift_id);
      if (!other) continue;
      if (
        dateRangesOverlap(dto.startDate, endDate, e.start_date, e.end_date) &&
        shiftsCollide(ruleOf(shift), ruleOf(other))
      ) {
        throw new ConflictException(
          `${names.get(this.targetIdOf(e))} conflicts with "${other.name}" (${e.start_date} to ${e.end_date ?? "open ended"}): both would apply on the same days. ` +
            `Nothing was saved. Change the dates, or remove the existing assignment first.`
        );
      }
    }

    try {
      await this.db.insert(schedule_assignments).values(
        dto.targetIds.map((id) => ({
          organization_id: organizationId,
          shift_id: dto.shiftId,
          target_type: dto.targetType,
          department_id: dto.targetType === "DEPARTMENT" ? id : null,
          employee_group_id: dto.targetType === "GROUP" ? id : null,
          employee_id: dto.targetType === "EMPLOYEE" ? id : null,
          start_date: dto.startDate,
          end_date: endDate,
          created_by_user_id: userId,
        }))
      );
    } catch (err) {
      const e = err as { code?: string; cause?: { code?: string } };
      if ((e.code ?? e.cause?.code) === "23505") {
        throw new ConflictException(
          "A selected target already has this shift starting on that date. Nothing was saved. Pick a different start date or shift."
        );
      }
      throw err;
    }
    const n = dto.targetIds.length;
    return {
      message: `Shift "${shift.name}" assigned to ${n} ${dto.targetType.toLowerCase()}${n === 1 ? "" : "s"}.`,
    };
  }

  async remove(organizationId: string, id: string, branchScope: string | null) {
    if (branchScope) {
      const [inScope] = await this.db
        .select({ id: schedule_assignments.id })
        .from(schedule_assignments)
        .leftJoin(departments, eq(departments.id, schedule_assignments.department_id))
        .leftJoin(employees, eq(employees.id, schedule_assignments.employee_id))
        .where(
          and(
            eq(schedule_assignments.id, id),
            eq(schedule_assignments.organization_id, organizationId),
            or(eq(departments.branch_id, branchScope), eq(employees.branch_id, branchScope))
          )
        )
        .limit(1);
      if (!inScope) throw new NotFoundException("Assignment not found in this organization.");
    }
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
  async resolve(
    organizationId: string,
    employeeId: string,
    date: string,
    branchScope: string | null
  ) {
    if (!isRealDate(date)) throw new BadRequestException("Enter a valid date (YYYY-MM-DD).");

    const [emp] = await this.db
      .select({ id: employees.id, departmentId: employees.department_id })
      .from(employees)
      .where(
        and(
          eq(employees.id, employeeId),
          eq(employees.organization_id, organizationId),
          branchScope ? eq(employees.branch_id, branchScope) : undefined
        )
      )
      .limit(1);
    if (!emp) throw new NotFoundException("Employee not found in this organization.");

    const [org] = await this.db
      .select({ tz: organizations.default_timezone })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);
    const timeZone = org?.tz || "Asia/Dubai";

    const memberships = await this.db
      .select({ groupId: employee_group_members.employee_group_id })
      .from(employee_group_members)
      .where(eq(employee_group_members.employee_id, employeeId));
    const groupIds = memberships.map((m) => m.groupId);

    // Only assignments that can target this employee, directly or via department or group.
    const [rows, shifts] = await Promise.all([
      this.db
        .select()
        .from(schedule_assignments)
        .where(
          and(
            eq(schedule_assignments.organization_id, organizationId),
            or(
              eq(schedule_assignments.employee_id, employeeId),
              eq(schedule_assignments.department_id, emp.departmentId),
              groupIds.length ? inArray(schedule_assignments.employee_group_id, groupIds) : undefined
            )
          )
        ),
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
        groupIds,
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
