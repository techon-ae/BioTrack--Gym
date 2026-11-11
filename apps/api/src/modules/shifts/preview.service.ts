import { Injectable, BadRequestException } from "@nestjs/common";
import {
  schedule_assignments,
  employees,
  employee_group_members,
  rule_sets,
  rule_set_departments,
  holidays,
  roster_days,
  eq,
  and,
  asc,
  or,
  inArray,
  sql,
} from "@biometric/db";
import {
  addDays,
  dayTypeFor,
  findCompetingAssignments,
  resolveAssignment,
  resolveRuleSet,
  shiftAppliesOn,
  weekdayOf,
  type AssignmentRule,
  type AssignmentTargetType,
  type DayType,
  type EmployeeContext,
  type ResolvedScope,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { employeeWhere } from "../../common/scope/scope-filter";
import { ShiftsService } from "./shifts.service";
import { PreviewQueryDto } from "./dto";

const MAX_DAYS = 62;

const isRealDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

export interface CalendarDay {
  date: string;
  weekday: number;
  dayType: DayType;
  holidayName: string | null;
}

/**
 * Calculated schedule: who works which shift on which day, with weekends and holidays.
 * Nothing is stored; it is derived from assignments, shifts, time tables, holidays and weekends.
 */
@Injectable()
export class PreviewService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly shiftsService: ShiftsService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /**
   * Every rule set of the company with its departments and the holidays that overlap
   * the range, so each employee's own rule set can be resolved without more queries.
   */
  private async ruleBook(organizationId: string, from: string, to: string) {
    const [sets, links, holidayRows] = await Promise.all([
      this.db
        .select({
          id: rule_sets.id,
          name: rule_sets.name,
          scope: rule_sets.scope,
          isActive: rule_sets.is_active,
          employeeGroupId: rule_sets.employee_group_id,
          weekendDays: rule_sets.weekend_days,
          weekendColor: rule_sets.weekend_color,
          createdAt: rule_sets.created_at,
        })
        .from(rule_sets)
        .where(eq(rule_sets.organization_id, organizationId)),
      this.db
        .select({ ruleSetId: rule_set_departments.rule_set_id, departmentId: rule_set_departments.department_id })
        .from(rule_set_departments)
        .where(eq(rule_set_departments.organization_id, organizationId)),
      this.db
        .select({
          ruleSetId: holidays.rule_set_id,
          name: holidays.name,
          startDate: holidays.start_date,
          endDate: holidays.end_date,
        })
        .from(holidays)
        .where(
          and(
            eq(holidays.organization_id, organizationId),
            sql`${holidays.start_date} <= ${to}`,
            sql`${holidays.end_date} >= ${from}`
          )
        ),
    ]);

    const ruleSets = sets.map((s) => ({
      ...s,
      createdAt: s.createdAt.toISOString(),
      departmentIds: links.filter((l) => l.ruleSetId === s.id).map((l) => l.departmentId),
    }));
    const holidaysByRuleSet = new Map<string, typeof holidayRows>();
    for (const h of holidayRows) {
      holidaysByRuleSet.set(h.ruleSetId, [...(holidaysByRuleSet.get(h.ruleSetId) ?? []), h]);
    }
    return { ruleSets, holidaysByRuleSet };
  }

  /**
   * Weekend / holiday type of every date for each person, from that person's own rule set
   * (group, then department, then Global; holidays are not inherited). Used by the preview
   * and when finished days are locked, so both agree.
   */
  async dayCalendar(organizationId: string, dates: string[]) {
    const book = await this.ruleBook(organizationId, dates[0], dates[dates.length - 1]);
    type RuleSet = (typeof book.ruleSets)[number];
    // Day types depend only on the rule set, so work them out once per rule set.
    const cache = new Map<string, CalendarDay[]>();
    const daysFor = (ruleSet: RuleSet | null): CalendarDay[] => {
      const key = ruleSet?.id ?? "";
      let days = cache.get(key);
      if (!days) {
        const ruleHolidays = ruleSet ? (book.holidaysByRuleSet.get(ruleSet.id) ?? []) : [];
        days = dates.map((date) => ({
          date,
          weekday: weekdayOf(date),
          ...dayTypeFor(ruleSet?.weekendDays ?? [], ruleHolidays, date),
        }));
        cache.set(key, days);
      }
      return days;
    };
    return {
      ruleSetFor: (ctx: EmployeeContext): RuleSet | null => resolveRuleSet(book.ruleSets, ctx),
      daysFor,
    };
  }

  async preview(organizationId: string, scope: ResolvedScope, q: PreviewQueryDto) {
    if (!isRealDate(q.from) || !isRealDate(q.to)) throw new BadRequestException("Enter valid dates.");
    if (q.to < q.from) throw new BadRequestException("End date cannot be before the start date.");

    const dates: string[] = [];
    for (let d = q.from; d <= q.to && dates.length <= MAX_DAYS; d = addDays(d, 1)) dates.push(d);
    if (dates.length > MAX_DAYS) {
      throw new BadRequestException(`Choose a range of at most ${MAX_DAYS} days.`);
    }

    // Only people within the person's data access, narrowed by the chosen filters.
    const where = and(
      eq(employees.organization_id, organizationId),
      sql`${employees.status} != 'TERMINATED'`,
      employeeWhere(scope),
      q.branchId ? eq(employees.branch_id, q.branchId) : undefined,
      q.departmentId ? eq(employees.department_id, q.departmentId) : undefined,
      q.employeeId ? eq(employees.id, q.employeeId) : undefined
    );

    const [[{ total }], emps] = await Promise.all([
      this.db.select({ total: sql<number>`count(*)::int` }).from(employees).where(where),
      this.db
        .select({
          id: employees.id,
          code: employees.employee_code,
          first: employees.first_name,
          last: employees.last_name,
          departmentId: employees.department_id,
        })
        .from(employees)
        .where(where)
        .orderBy(asc(employees.first_name), asc(employees.employee_code), asc(employees.id))
        .limit(q.pageSize)
        .offset((q.page - 1) * q.pageSize),
    ]);

    // Only assignments that overlap the range and target someone on this page.
    const groupRows = emps.length
      ? await this.db
          .select({
            employeeId: employee_group_members.employee_id,
            groupId: employee_group_members.employee_group_id,
          })
          .from(employee_group_members)
          .where(
            and(
              eq(employee_group_members.organization_id, organizationId),
              inArray(employee_group_members.employee_id, emps.map((e) => e.id))
            )
          )
      : [];
    const targetIds = {
      employees: emps.map((e) => e.id),
      departments: [...new Set(emps.map((e) => e.departmentId))],
      groups: [...new Set(groupRows.map((m) => m.groupId))],
    };

    // Finished days are shown from the locked record, not from today's settings.
    const recordedRows = emps.length
      ? await this.db
          .select()
          .from(roster_days)
          .where(
            and(
              eq(roster_days.organization_id, organizationId),
              inArray(roster_days.employee_id, emps.map((e) => e.id)),
              sql`${roster_days.work_date} >= ${q.from}`,
              sql`${roster_days.work_date} <= ${q.to}`
            )
          )
      : [];
    const recorded = new Map(recordedRows.map((r) => [`${r.employee_id}|${r.work_date}`, r]));
    const recordedShifts = new Map<
      string,
      { id: string; name: string; startTime: string; endTime: string; crossesMidnight: boolean }
    >();

    const [calendar, assignmentRows, shifts] = await Promise.all([
      this.dayCalendar(organizationId, dates),
      emps.length
        ? this.db
            .select()
            .from(schedule_assignments)
            .where(
              and(
                eq(schedule_assignments.organization_id, organizationId),
                sql`${schedule_assignments.start_date} <= ${q.to}`,
                sql`(${schedule_assignments.end_date} IS NULL OR ${schedule_assignments.end_date} >= ${q.from})`,
                or(
                  inArray(schedule_assignments.employee_id, targetIds.employees),
                  inArray(schedule_assignments.department_id, targetIds.departments),
                  targetIds.groups.length
                    ? inArray(schedule_assignments.employee_group_id, targetIds.groups)
                    : undefined
                )
              )
            )
        : Promise.resolve([]),
      this.shiftsService.listShifts(organizationId),
    ]);

    const shiftById = new Map(shifts.map((s) => [s.id, s]));
    const rules: AssignmentRule[] = assignmentRows.map((r) => ({
      id: r.id,
      shiftId: r.shift_id,
      targetType: r.target_type,
      targetId: (r.department_id ?? r.employee_group_id ?? r.employee_id) as string,
      startDate: r.start_date,
      endDate: r.end_date,
    }));
    const groupsByEmployee = new Map<string, string[]>();
    for (const m of groupRows) {
      groupsByEmployee.set(m.employeeId, [...(groupsByEmployee.get(m.employeeId) ?? []), m.groupId]);
    }

    const usedShiftIds = new Set<string>();
    const rows = emps.map((e) => {
      const ctx = {
        employeeId: e.id,
        departmentId: e.departmentId,
        groupIds: groupsByEmployee.get(e.id) ?? [],
      };
      const ruleSet = calendar.ruleSetFor(ctx);
      // A locked day keeps the day type it was recorded with.
      const days = calendar.daysFor(ruleSet).map((d) => {
        const rec = recorded.get(`${e.id}|${d.date}`);
        return rec ? { ...d, dayType: rec.day_type as DayType, holidayName: rec.holiday_name } : d;
      });
      const cells = dates.map((date) => {
        const rec = recorded.get(`${e.id}|${date}`);
        if (rec) {
          if (!rec.shift_name || !rec.start_time || !rec.end_time) return null;
          const start = rec.start_time.slice(0, 5);
          const end = rec.end_time.slice(0, 5);
          const key = `rec:${rec.shift_name}|${start}|${end}`;
          recordedShifts.set(key, {
            id: key,
            name: rec.shift_name,
            startTime: start,
            endTime: end,
            crossesMidnight: rec.crosses_midnight ?? false,
          });
          return {
            shiftId: key,
            via: (rec.assigned_via ?? "EMPLOYEE") as AssignmentTargetType,
            conflict: rec.conflict,
            recorded: true,
          };
        }
        const applies = (a: AssignmentRule, d: string) => {
          const s = shiftById.get(a.shiftId);
          return !!s && shiftAppliesOn(s, d);
        };
        const match = resolveAssignment(rules, ctx, date, applies);
        if (!match) return null;
        usedShiftIds.add(match.shiftId);
        return {
          shiftId: match.shiftId,
          via: match.targetType as AssignmentTargetType,
          // Another assignment at the same level also applies: the setup is ambiguous.
          conflict: findCompetingAssignments(rules, ctx, date, match, applies).length > 0,
          recorded: false,
        };
      });
      return {
        employeeId: e.id,
        name: `${e.first}${e.last ? " " + e.last : ""}`,
        code: e.code,
        ruleSet: ruleSet
          ? { id: ruleSet.id, name: ruleSet.name, scope: ruleSet.scope, weekendColor: ruleSet.weekendColor }
          : null,
        days,
        cells,
      };
    });

    return {
      from: q.from,
      to: q.to,
      page: q.page,
      pageSize: q.pageSize,
      total,
      // Plain dates for the header. Weekends and holidays differ per employee (see each row's days).
      days: dates.map((date) => ({ date, weekday: weekdayOf(date) })),
      shifts: [
        ...[...usedShiftIds].map((id) => {
          const s = shiftById.get(id)!;
          return {
            id,
            name: s.name,
            startTime: s.startTime,
            endTime: s.endTime,
            crossesMidnight: s.crossesMidnight,
          };
        }),
        ...recordedShifts.values(),
      ],
      employees: rows,
    };
  }
}
