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
import { anchorShift, addDays, dateRangesOverlap, findCompetingAssignments, localDateOf, resolveAssignment, shiftAppliesOn, shiftsCollide, shiftWindow, weekOfMonth, weekdayOf, type AssignmentRule, type ShiftRule, hoursOn } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { inIds } from "../../common/scope/scope-filter";
import { ShiftsService } from "./shifts.service";
import { RosterService } from "./roster.service";
import { ShiftAuditService } from "./shift-audit.service";
import {
  ChangeAssignmentDto,
  CreateAssignmentDto,
  EndAssignmentDto,
  ListAssignmentsQueryDto,
  UpdateShiftDto,
} from "./dto";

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
  cycle: s.cycle,
});

@Injectable()
export class AssignmentsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly shiftsService: ShiftsService,
    private readonly roster: RosterService,
    private readonly audit: ShiftAuditService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  private targetIdOf(row: typeof schedule_assignments.$inferSelect): string {
    return (row.department_id ?? row.employee_group_id ?? row.employee_id) as string;
  }

  /** Departments and groups for the "assign to" dropdowns. Employees are searched separately. */
  async targets(organizationId: string, branchScope: string[] | null) {
    const [deps, groups] = await Promise.all([
      this.db
        .select({ id: departments.id, name: departments.name })
        .from(departments)
        .where(
          and(
            eq(departments.organization_id, organizationId),
            inIds(departments.branch_id, branchScope)
          )
        )
        .orderBy(asc(departments.name)),
      // A group can span branches, so only whole-company access sees them here.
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
  async employeeOptions(organizationId: string, branchScope: string[] | null, q?: string, limit?: number) {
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
          inIds(employees.branch_id, branchScope),
          pattern
            ? sql`((${employees.first_name} || coalesce(' ' || ${employees.last_name}, '')) ILIKE ${pattern} OR ${employees.employee_code} ILIKE ${pattern})`
            : undefined
        )
      )
      .orderBy(asc(employees.first_name), asc(employees.employee_code))
      .limit(Math.min(Math.max(limit ?? OPTIONS_LIMIT, 1), 300));
    return rows.map((e) => ({ id: e.id, name: `${e.first}${e.last ? " " + e.last : ""} (${e.code})` }));
  }

  /** One page of assignments, newest start first. Names are joined in a single query. */
  async list(organizationId: string, query: ListAssignmentsQueryDto, branchScope: string[] | null) {
    const targetName = sql<string>`coalesce(${departments.name}, ${employee_groups.name}, ${employees.first_name} || coalesce(' ' || ${employees.last_name}, '') || ' (' || ${employees.employee_code} || ')')`;
    const pattern = likePattern(query.search);
    const where = and(
      eq(schedule_assignments.organization_id, organizationId),
      query.targetType ? eq(schedule_assignments.target_type, query.targetType) : undefined,
      branchScope
        ? or(inIds(departments.branch_id, branchScope), inIds(employees.branch_id, branchScope))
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
        temporary: schedule_assignments.is_temporary,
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
    branchScope: string[] | null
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
            inIds(departments.branch_id, branchScope)
          )
        );
    } else if (type === "GROUP") {
      if (branchScope) {
        throw new ForbiddenException(
          "Only accounts that see the whole company can assign shifts to groups, because a group can span branches."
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
            inIds(employees.branch_id, branchScope)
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
    branchScope: string[] | null
  ) {
    const endDate = dto.endDate || null;
    const temporary = dto.temporary ?? false;
    if (temporary && !endDate) throw new BadRequestException("A temporary shift needs a last day.");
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

    // Finished days are locked for payroll, so nothing can start before today.
    const today = await this.roster.today(organizationId);
    if (dto.startDate < today) {
      throw new BadRequestException(
        `The start date cannot be before today (${today}): finished days are locked for payroll.`
      );
    }

    await this.assertNoTargetClash({
      organizationId,
      shift,
      allShifts,
      targetType: dto.targetType,
      targetIds: dto.targetIds,
      startDate: dto.startDate,
      endDate,
      names,
      temporary,
    });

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
          is_temporary: temporary,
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
    await this.audit.record({
      organizationId,
      userId,
      action: "ASSIGNMENT_CREATE",
      entity: "schedule_assignment",
      details: {
        shift: shift.name,
        shiftId: shift.id,
        targetType: dto.targetType,
        targets: dto.targetIds.map((id) => ({ id, name: names.get(id) ?? "" })),
        startDate: dto.startDate,
        endDate,
        temporary,
      },
    });
    return {
      message: `${temporary ? "Temporary shift" : "Shift"} "${shift.name}" assigned to ${n} ${dto.targetType.toLowerCase()}${n === 1 ? "" : "s"}.`,
    };
  }

  /** For a shift change request: the shift exists and the person has no temporary shift on those days. */
  async assertTemporaryFree(
    organizationId: string,
    change: { employeeId: string; shiftId: string; startDate: string; endDate: string }
  ): Promise<void> {
    const allShifts = await this.shiftsService.listShifts(organizationId);
    const shift = allShifts.find((s) => s.id === change.shiftId);
    if (!shift) throw new BadRequestException("Selected shift does not exist.");
    const names = await this.targetNames(organizationId, [{ type: "EMPLOYEE", id: change.employeeId }]);
    await this.assertNoTargetClash({
      organizationId,
      shift,
      allShifts,
      targetType: "EMPLOYEE",
      targetIds: [change.employeeId],
      startDate: change.startDate,
      endDate: change.endDate,
      names: new Map([[change.employeeId, names.get(`EMPLOYEE:${change.employeeId}`) ?? "This employee"]]),
      temporary: true,
    });
  }

  /**
   * One target cannot have two shifts that can fall on the same days in overlapping dates, and a
   * member of two groups cannot end up with two clashing group shifts. Temporary shifts are
   * compared only with each other, since they are meant to sit on top of the usual ones. Shared
   * by assigning, changing and extending, so the rule is identical everywhere.
   */
  private async assertNoTargetClash(args: {
    organizationId: string;
    shift: ShiftRow;
    allShifts: ShiftRow[];
    targetType: CreateAssignmentDto["targetType"];
    targetIds: string[];
    startDate: string;
    endDate: string | null;
    names: Map<string, string>;
    temporary: boolean;
    excludeAssignmentId?: string;
  }) {
    const { organizationId, shift, allShifts, targetType, targetIds, startDate, endDate, names } = args;
    const column =
      targetType === "DEPARTMENT"
        ? schedule_assignments.department_id
        : targetType === "GROUP"
        ? schedule_assignments.employee_group_id
        : schedule_assignments.employee_id;
    const existing = await this.db
      .select()
      .from(schedule_assignments)
      .where(
        and(
          eq(schedule_assignments.organization_id, organizationId),
          eq(schedule_assignments.target_type, targetType),
          eq(schedule_assignments.is_temporary, args.temporary),
          inArray(column, targetIds)
        )
      );
    const shiftById = new Map(allShifts.map((s) => [s.id, s]));
    for (const e of existing) {
      if (e.id === args.excludeAssignmentId) continue;
      const other = shiftById.get(e.shift_id);
      if (!other) continue;
      if (
        dateRangesOverlap(startDate, endDate, e.start_date, e.end_date) &&
        shiftsCollide(ruleOf(shift), ruleOf(other))
      ) {
        throw new ConflictException(
          `${names.get(this.targetIdOf(e))} conflicts with "${other.name}" (${e.start_date} to ${e.end_date ?? "open ended"}): both would apply on the same days. ` +
            `Nothing was saved. Change the dates, or end the existing assignment first.`
        );
      }
    }

    if (targetType === "GROUP") {
      const clash = await this.findSharedMemberClash({
        organizationId,
        groupIds: targetIds,
        startDate,
        endDate,
        rule: ruleOf(shift),
        shiftId: shift.id,
        allShifts,
        temporary: args.temporary,
      });
      if (clash) throw new ConflictException(clash);
    }
  }

  /** Loads an assignment within the caller's branches (null = all). */
  private async loadInScope(organizationId: string, id: string, branchScope: string[] | null) {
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
            or(inIds(departments.branch_id, branchScope), inIds(employees.branch_id, branchScope))
          )
        )
        .limit(1);
      if (!inScope) throw new NotFoundException("Assignment not found in this organization.");
    }
    const [row] = await this.db
      .select()
      .from(schedule_assignments)
      .where(and(eq(schedule_assignments.id, id), eq(schedule_assignments.organization_id, organizationId)))
      .limit(1);
    if (!row) throw new NotFoundException("Assignment not found in this organization.");
    return row;
  }

  /**
   * Sets the last day an assignment applies (or reopens it). The end can be moved to yesterday at
   * the earliest: days that are over are locked for payroll and cannot be taken away.
   */
  async end(
    organizationId: string,
    id: string,
    dto: EndAssignmentDto,
    userId: string | null,
    branchScope: string[] | null
  ) {
    const row = await this.loadInScope(organizationId, id, branchScope);
    const endDate = dto.endDate || null;
    if (endDate && !isRealDate(endDate)) throw new BadRequestException("Enter a valid date.");
    if (endDate && endDate < row.start_date) {
      throw new BadRequestException("End date cannot be before the start date.");
    }
    const yesterday = await this.roster.yesterday(organizationId);
    if (endDate && endDate < yesterday) {
      throw new BadRequestException(
        `Finished days are locked for payroll, so an assignment cannot end before ${yesterday}. ` +
          `To stop it from today, set its end date to ${yesterday}.`
      );
    }
    if (row.is_temporary && !endDate) throw new BadRequestException("A temporary shift needs a last day.");
    if (endDate === row.end_date) return { message: "The end date is unchanged.", id };

    // Extending (or reopening) adds days, so those days must not clash with the target's other shifts.
    const extending = row.end_date !== null && (endDate === null || endDate > row.end_date);
    if (extending) {
      const allShifts = await this.shiftsService.listShifts(organizationId);
      const shift = allShifts.find((s) => s.id === row.shift_id);
      if (shift) {
        const targetId = this.targetIdOf(row);
        const names = await this.targetNames(organizationId, [{ type: row.target_type, id: targetId }]);
        await this.assertNoTargetClash({
          organizationId,
          shift,
          allShifts,
          targetType: row.target_type,
          targetIds: [targetId],
          startDate: addDays(row.end_date as string, 1),
          endDate,
          names: new Map([[targetId, names.get(`${row.target_type}:${targetId}`) ?? ""]]),
          temporary: row.is_temporary,
          excludeAssignmentId: row.id,
        });
      }
    }

    await this.db
      .update(schedule_assignments)
      .set({ end_date: endDate, updated_at: new Date() })
      .where(and(eq(schedule_assignments.id, id), eq(schedule_assignments.organization_id, organizationId)));
    await this.audit.record({
      organizationId,
      userId,
      action: "ASSIGNMENT_END",
      entity: "schedule_assignment",
      entityId: id,
      details: { shiftId: row.shift_id, before: { endDate: row.end_date }, after: { endDate } },
    });
    return {
      message: endDate ? `Assignment now ends on ${endDate}.` : "Assignment is now open ended.",
      id,
    };
  }

  /**
   * Moves a target to another shift from a date: the current assignment ends the day before and a
   * new one starts, in one step. The old assignment is kept, so the past stays on record.
   */
  async change(
    organizationId: string,
    dto: ChangeAssignmentDto,
    userId: string | null,
    branchScope: string[] | null
  ) {
    if (!isRealDate(dto.effectiveDate)) throw new BadRequestException("Enter a valid date.");
    const old = await this.loadInScope(organizationId, dto.assignmentId, branchScope);
    const today = await this.roster.today(organizationId);
    if (dto.effectiveDate < today) {
      throw new BadRequestException(
        `The new shift can only start today (${today}) or later: finished days are locked for payroll.`
      );
    }
    if (dto.effectiveDate <= old.start_date) {
      throw new BadRequestException(
        `The new shift must start after the current one began (${old.start_date}). ` +
          `If the current assignment has not started yet, remove it and assign the new shift instead.`
      );
    }
    if (old.end_date && dto.effectiveDate > old.end_date) {
      throw new BadRequestException(
        `The current assignment already ends on ${old.end_date}. Assign the new shift directly.`
      );
    }
    if (dto.shiftId === old.shift_id) throw new BadRequestException("This target is already on that shift.");

    const allShifts = await this.shiftsService.listShifts(organizationId);
    const shift = allShifts.find((s) => s.id === dto.shiftId);
    if (!shift) throw new BadRequestException("Selected shift does not exist.");
    const oldShift = allShifts.find((s) => s.id === old.shift_id);
    const targetId = this.targetIdOf(old);
    const names = await this.loadTargets(organizationId, old.target_type, [targetId], branchScope);

    await this.assertNoTargetClash({
      organizationId,
      shift,
      allShifts,
      targetType: old.target_type,
      targetIds: [targetId],
      startDate: dto.effectiveDate,
      endDate: old.end_date,
      names,
      temporary: old.is_temporary,
      excludeAssignmentId: old.id,
    });

    const lastDayOfOld = addDays(dto.effectiveDate, -1);
    await this.db.transaction(async (tx) => {
      await tx
        .update(schedule_assignments)
        .set({ end_date: lastDayOfOld, updated_at: new Date() })
        .where(and(eq(schedule_assignments.id, old.id), eq(schedule_assignments.organization_id, organizationId)));
      await tx.insert(schedule_assignments).values({
        organization_id: organizationId,
        shift_id: dto.shiftId,
        target_type: old.target_type,
        department_id: old.department_id,
        employee_group_id: old.employee_group_id,
        employee_id: old.employee_id,
        start_date: dto.effectiveDate,
        end_date: old.end_date,
        is_temporary: old.is_temporary,
        created_by_user_id: userId,
      });
    });
    await this.audit.record({
      organizationId,
      userId,
      action: "ASSIGNMENT_CHANGE",
      entity: "schedule_assignment",
      entityId: old.id,
      details: {
        target: { type: old.target_type, id: targetId, name: names.get(targetId) ?? "" },
        from: { shift: oldShift?.name ?? "", shiftId: old.shift_id, endsOn: lastDayOfOld },
        to: { shift: shift.name, shiftId: shift.id, startsOn: dto.effectiveDate },
      },
    });
    return {
      message:
        `${names.get(targetId) ?? "Target"} moves from "${oldShift?.name ?? "the old shift"}" to "${shift.name}" ` +
        `on ${dto.effectiveDate}. The old shift ends on ${lastDayOfOld} and stays on record.`,
    };
  }

  /** Names for targets, keyed "TYPE:id", used in conflict messages. */
  private async targetNames(
    organizationId: string,
    pairs: { type: string; id: string }[]
  ): Promise<Map<string, string>> {
    const ids = (type: string) => [...new Set(pairs.filter((p) => p.type === type).map((p) => p.id))];
    const dep = ids("DEPARTMENT");
    const grp = ids("GROUP");
    const emp = ids("EMPLOYEE");
    const [d, g, e] = await Promise.all([
      dep.length
        ? this.db
            .select({ id: departments.id, name: departments.name })
            .from(departments)
            .where(and(eq(departments.organization_id, organizationId), inArray(departments.id, dep)))
        : [],
      grp.length
        ? this.db
            .select({ id: employee_groups.id, name: employee_groups.name })
            .from(employee_groups)
            .where(and(eq(employee_groups.organization_id, organizationId), inArray(employee_groups.id, grp)))
        : [],
      emp.length
        ? this.db
            .select({
              id: employees.id,
              first: employees.first_name,
              last: employees.last_name,
              code: employees.employee_code,
            })
            .from(employees)
            .where(and(eq(employees.organization_id, organizationId), inArray(employees.id, emp)))
        : [],
    ]);
    const map = new Map<string, string>();
    d.forEach((x) => map.set(`DEPARTMENT:${x.id}`, x.name));
    g.forEach((x) => map.set(`GROUP:${x.id}`, x.name));
    e.forEach((x) => map.set(`EMPLOYEE:${x.id}`, `${x.first}${x.last ? " " + x.last : ""} (${x.code})`));
    return map;
  }

  /**
   * Someone who belongs to two groups whose shifts fall on the same days has no clear shift.
   * Returns a message when assigning `rule` to `groupIds` would create that, otherwise null.
   * (Membership can change later, so the date check and the Preview also flag it.)
   */
  private async findSharedMemberClash(args: {
    organizationId: string;
    groupIds: string[];
    startDate: string;
    endDate: string | null;
    rule: ShiftRule;
    shiftId: string;
    allShifts: ShiftRow[];
    temporary: boolean;
  }): Promise<string | null> {
    const { organizationId, groupIds, startDate, endDate, rule, shiftId, allShifts, temporary } = args;
    const shiftById = new Map(allShifts.map((s) => [s.id, s]));

    const overlapping = await this.db
      .select()
      .from(schedule_assignments)
      .where(
        and(
          eq(schedule_assignments.organization_id, organizationId),
          eq(schedule_assignments.target_type, "GROUP"),
          eq(schedule_assignments.is_temporary, temporary),
          sql`(${schedule_assignments.end_date} IS NULL OR ${schedule_assignments.end_date} >= ${startDate})`,
          endDate ? sql`${schedule_assignments.start_date} <= ${endDate}` : undefined
        )
      );
    const clashing = overlapping.filter((o) => {
      const other = shiftById.get(o.shift_id);
      return (
        !!o.employee_group_id &&
        !groupIds.includes(o.employee_group_id) &&
        o.shift_id !== shiftId &&
        !!other &&
        shiftsCollide(rule, ruleOf(other))
      );
    });
    if (clashing.length === 0) return null;

    const otherGroupIds = [...new Set(clashing.map((o) => o.employee_group_id as string))];
    const members = await this.db
      .select({
        employeeId: employee_group_members.employee_id,
        groupId: employee_group_members.employee_group_id,
      })
      .from(employee_group_members)
      .where(inArray(employee_group_members.employee_group_id, [...groupIds, ...otherGroupIds]));
    const inTarget = new Map(
      members.filter((m) => groupIds.includes(m.groupId)).map((m) => [m.employeeId, m.groupId])
    );
    const hits = members.filter((m) => otherGroupIds.includes(m.groupId) && inTarget.has(m.employeeId));
    if (hits.length === 0) return null;

    const first = hits[0];
    const clashAssignment = clashing.find((o) => o.employee_group_id === first.groupId);
    const names = await this.targetNames(organizationId, [
      { type: "EMPLOYEE", id: first.employeeId },
      { type: "GROUP", id: inTarget.get(first.employeeId) as string },
      { type: "GROUP", id: first.groupId },
    ]);
    const who = names.get(`EMPLOYEE:${first.employeeId}`) ?? "An employee";
    const g1 = names.get(`GROUP:${inTarget.get(first.employeeId)}`) ?? "a group";
    const g2 = names.get(`GROUP:${first.groupId}`) ?? "another group";
    const otherShift = clashAssignment ? shiftById.get(clashAssignment.shift_id)?.name : undefined;
    const count = new Set(hits.map((h) => h.employeeId)).size;
    return (
      `${who} is in both "${g1}" and "${g2}", and their shifts (this one and "${otherShift ?? "another shift"}") ` +
      `would apply on the same days, so their shift would be unclear${count > 1 ? ` (${count} employees are affected)` : ""}. ` +
      `Nothing was saved. Remove them from one group, or change the dates.`
    );
  }

  /**
   * Editing the weeks or days of a shift can make it overlap another shift that the same target
   * already has. The clash check normally runs only when assigning, so run it again here and
   * refuse the edit if any existing assignment would end up with two shifts on the same days.
   */
  async assertShiftEditAllowed(organizationId: string, shiftId: string, dto: UpdateShiftDto) {
    const touchesCycle = dto.cycleUnit !== undefined || dto.cycleLength !== undefined || dto.cycleStart !== undefined || dto.cycleSlots !== undefined;
    if (dto.periodType === undefined && dto.weeks === undefined && dto.weekdays === undefined && !touchesCycle) return;
    const allShifts = await this.shiftsService.listShifts(organizationId);
    const existing = allShifts.find((s) => s.id === shiftId);
    if (!existing) return; // the update itself reports "not found"

    const periodType = dto.periodType ?? existing.periodType;
    const changed = periodType !== existing.periodType;
    const next: ShiftRule = {
      periodType,
      weeks: periodType === "WEEKLY" ? dto.weeks ?? (changed ? [] : existing.weeks) : [],
      weekdays: periodType === "DAILY" ? dto.weekdays ?? (changed ? [] : existing.weekdays) : [],
      cycle: periodType === "CYCLE" ? existing.cycle : null,
    };

    const mine = await this.db
      .select()
      .from(schedule_assignments)
      .where(
        and(
          eq(schedule_assignments.organization_id, organizationId),
          eq(schedule_assignments.shift_id, shiftId)
        )
      );
    if (mine.length === 0) return;

    const idsOf = (type: string, pick: (r: (typeof mine)[number]) => string | null) =>
      [...new Set(mine.filter((m) => m.target_type === type).map(pick).filter((x): x is string => !!x))];
    const dep = idsOf("DEPARTMENT", (r) => r.department_id);
    const grp = idsOf("GROUP", (r) => r.employee_group_id);
    const emp = idsOf("EMPLOYEE", (r) => r.employee_id);
    const sameTargets = [
      dep.length ? inArray(schedule_assignments.department_id, dep) : undefined,
      grp.length ? inArray(schedule_assignments.employee_group_id, grp) : undefined,
      emp.length ? inArray(schedule_assignments.employee_id, emp) : undefined,
    ].filter((c): c is NonNullable<typeof c> => !!c);
    const others = await this.db
      .select()
      .from(schedule_assignments)
      .where(
        and(
          eq(schedule_assignments.organization_id, organizationId),
          sql`${schedule_assignments.shift_id} <> ${shiftId}`,
          or(...sameTargets)
        )
      );

    const shiftById = new Map(allShifts.map((s) => [s.id, s]));
    for (const m of mine) {
      for (const o of others) {
        const other = shiftById.get(o.shift_id);
        if (
          other &&
          o.target_type === m.target_type &&
          o.is_temporary === m.is_temporary &&
          this.targetIdOf(o) === this.targetIdOf(m) &&
          dateRangesOverlap(m.start_date, m.end_date, o.start_date, o.end_date) &&
          shiftsCollide(next, ruleOf(other))
        ) {
          const names = await this.targetNames(organizationId, [
            { type: m.target_type, id: this.targetIdOf(m) },
          ]);
          throw new ConflictException(
            `Cannot change this shift: ${names.get(`${m.target_type}:${this.targetIdOf(m)}`) ?? "an assigned target"} ` +
              `also has "${other.name}" (${o.start_date} to ${o.end_date ?? "open ended"}), and with these weeks/days ` +
              `both would apply on the same days. Change or remove the assignments first, or pick different weeks/days.`
          );
        }
      }
    }

    // Groups: members of two groups must not end up with clashing shifts either.
    for (const m of mine.filter((r) => r.target_type === "GROUP" && r.employee_group_id)) {
      const clash = await this.findSharedMemberClash({
        organizationId,
        groupIds: [m.employee_group_id as string],
        startDate: m.start_date,
        endDate: m.end_date,
        rule: next,
        shiftId,
        allShifts,
        temporary: m.is_temporary,
      });
      if (clash) throw new ConflictException(`Cannot change this shift. ${clash}`);
    }
  }

  async remove(
    organizationId: string,
    id: string,
    userId: string | null,
    branchScope: string[] | null
  ) {
    const row = await this.loadInScope(organizationId, id, branchScope);
    const yesterday = await this.roster.yesterday(organizationId);
    if (row.start_date <= yesterday) {
      throw new ConflictException(
        `This assignment has already been in effect since ${row.start_date}. Past days are kept for payroll, ` +
          `so it cannot be removed. End it instead (set its end date), or change the shift from a date.`
      );
    }
    await this.db
      .delete(schedule_assignments)
      .where(and(eq(schedule_assignments.id, id), eq(schedule_assignments.organization_id, organizationId)));
    await this.audit.record({
      organizationId,
      userId,
      action: "ASSIGNMENT_DELETE",
      entity: "schedule_assignment",
      entityId: id,
      details: { shiftId: row.shift_id, targetType: row.target_type, startDate: row.start_date },
    });
    return { message: "Assignment removed.", id };
  }

  /**
   * "What shift does this person work on this date?" Uses the same shared rules the
   * attendance engine will use, so this is also a way to check a setup.
   */
  async resolve(
    organizationId: string,
    employeeId: string,
    date: string,
    branchScope: string[] | null
  ) {
    if (!isRealDate(date)) throw new BadRequestException("Enter a valid date (YYYY-MM-DD).");

    const [emp] = await this.db
      .select({ id: employees.id, departmentId: employees.department_id })
      .from(employees)
      .where(
        and(
          eq(employees.id, employeeId),
          eq(employees.organization_id, organizationId),
          inIds(employees.branch_id, branchScope)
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

    // A finished day is answered from the locked record, so it never changes with later edits.
    if (date < localDateOf(new Date(), timeZone)) {
      const rec = await this.roster.recordedDay(organizationId, employeeId, date);
      if (rec) {
        const recordedBase = {
          date,
          weekday: weekdayOf(date),
          weekOfMonth: weekOfMonth(date),
          timeZone,
          source: "RECORDED" as const,
          recordedAt: rec.locked_at.toISOString(),
          dayType: rec.day_type,
          ambiguous: rec.conflict,
          conflicts: [] as { shiftName: string; targetType: string; targetName: string }[],
        };
        if (!rec.shift_name || !rec.start_time || !rec.end_time) return { ...recordedBase, shift: null };
        const startTime = rec.start_time.slice(0, 5);
        const endTime = rec.end_time.slice(0, 5);
        const crossesMidnight = rec.crosses_midnight ?? false;
        const w = shiftWindow(date, { startTime, endTime, crossesMidnight }, timeZone);
        return {
          ...recordedBase,
          shift: {
            id: rec.shift_id ?? "",
            name: rec.shift_name,
            timeTableName: "",
            startTime,
            endTime,
            crossesMidnight,
            assignedVia: rec.assigned_via ?? "EMPLOYEE",
            startsAt: w.start.toISOString(),
            endsAt: w.end.toISOString(),
          },
        };
      }
    }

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
      temporary: r.is_temporary,
    }));

    const ctx = { employeeId, departmentId: emp.departmentId, groupIds };
    const applies = (a: AssignmentRule, d: string) => {
      const s = shiftById.get(a.shiftId);
      return !!s && shiftAppliesOn(anchorShift(ruleOf(s), a.startDate), d);
    };
    const match = resolveAssignment(rules, ctx, date, applies);

    const base = {
      date,
      weekday: weekdayOf(date),
      weekOfMonth: weekOfMonth(date),
      timeZone,
      source: "LIVE" as const,
    };
    const shift = match ? shiftById.get(match.shiftId) : undefined;
    if (!match || !shift) return { ...base, shift: null, conflicts: [] };

    // Other assignments at the same level that also apply: the setup is ambiguous.
    const competing = findCompetingAssignments(rules, ctx, date, match, applies);
    const competingNames = competing.length
      ? await this.targetNames(
          organizationId,
          competing.map((c) => ({ type: c.targetType, id: c.targetId }))
        )
      : new Map<string, string>();
    const conflicts = competing.map((c) => ({
      shiftName: shiftById.get(c.shiftId)?.name ?? "",
      targetType: c.targetType,
      targetName: competingNames.get(`${c.targetType}:${c.targetId}`) ?? "",
    }));

    const h = hoursOn(anchorShift(shift, match.startDate), date);
    const w = shiftWindow(date, h, timeZone);
    return {
      ...base,
      shift: {
        id: shift.id,
        name: shift.name,
        timeTableName: h.timeTableName ?? shift.timeTableName,
        startTime: h.startTime,
        endTime: h.endTime,
        crossesMidnight: h.crossesMidnight,
        assignedVia: match.targetType,
        startsAt: w.start.toISOString(),
        endsAt: w.end.toISOString(),
      },
      conflicts,
    };
  }
}
