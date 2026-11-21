import { Injectable, BadRequestException } from "@nestjs/common";
import {
  schedule_assignments,
  employees,
  departments,
  branches,
  employee_group_members,
  rule_sets,
  rule_set_departments,
  rule_set_employees,
  holidays,
  roster_days,
  organizations,
  eq,
  and,
  asc,
  or,
  inArray,
  sql,
} from "@biometric/db";
import { anchorShift, addDays, dayTypeFor, findCompetingAssignments, localDateOf, resolveAssignment, resolveRuleSet, shiftAppliesOn, weekdayOf, type AssignmentRule, type AssignmentTargetType, type DayType, type EmployeeContext, type ResolvedScope, hoursOn } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { employeeWhere } from "../../common/scope/scope-filter";
import { ShiftsService } from "./shifts.service";
import { PreviewQueryDto } from "./dto";

const MAX_DAYS = 62;

/**
 * People x days worked out in one request. Up to this many, everyone matching the filters is
 * calculated, so the daily counts and the "needs attention" filter cover all of them (about
 * 5,700 people for a week, 1,300 for a month). Above it only the requested page is calculated.
 */
const MAX_COUNTED_CELLS = 40_000;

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
 * A shift as the calendar shows it. `colorIndex` is its place in the company's shift list (by
 * name), so it keeps its colour on every page and week; -1 for a saved shift that no longer exists.
 */
export interface PreviewShift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  crossesMidnight: boolean;
  colorIndex: number;
}

export interface PreviewCell {
  shiftId: string;
  via: AssignmentTargetType;
  conflict: boolean;
  recorded: boolean;
}

/** One person's day: weekend or holiday from their own rule set, and whether they work here then. */
export interface PreviewRowDay {
  dayType: DayType;
  holidayName: string | null;
  /** False before the join date or after the end date: no shift is expected. */
  employed: boolean;
  /** The day is over: a missing shift can no longer be fixed, so it is not flagged. */
  finished: boolean;
}

export interface PreviewRow {
  employeeId: string;
  name: string;
  code: string;
  /** The department and its branch (two branches can have a department with the same name). */
  department: { id: string; name: string; branchName: string };
  ruleSet: { id: string; name: string; scope: string; weekendColor: string | null } | null;
  days: PreviewRowDay[];
  cells: (PreviewCell | null)[];
}

/** Counts over everyone matching the filters (not only the page shown). */
export interface PreviewSummary {
  people: number;
  /** People with at least one working day that has no shift. */
  missing: number;
  /** People with at least one working day where two shifts at the same level apply. */
  clashes: number;
  /** Per date, in order: people scheduled to work, and people with no shift on a working day. */
  perDay: { scheduled: number; missing: number }[];
}

interface PreviewEmployee {
  id: string;
  code: string;
  first: string;
  last: string | null;
  departmentId: string;
  departmentName: string;
  branchName: string;
  joinDate: string | null;
  endDate: string | null;
}

/** Only working days inside the employment dates, from today on, need a shift (finished days are locked). */
const needsShift = (d: PreviewRowDay) => d.employed && d.dayType === "WORKING" && !d.finished;

/** A working day with no shift, or with two shifts that clash. */
const needsAttention = (r: PreviewRow) =>
  r.days.some((d, i) => needsShift(d) && (!r.cells[i] || r.cells[i]!.conflict));

function summarize(rows: PreviewRow[], dayCount: number): PreviewSummary {
  const perDay = Array.from({ length: dayCount }, () => ({ scheduled: 0, missing: 0 }));
  let missing = 0;
  let clashes = 0;
  for (const r of rows) {
    let lacksShift = false;
    let clash = false;
    r.days.forEach((d, i) => {
      if (!d.employed || d.dayType !== "WORKING") return;
      const cell = r.cells[i];
      if (!cell) {
        // A finished day with no shift cannot be fixed any more: not a problem to show.
        if (d.finished) return;
        perDay[i].missing++;
        lacksShift = true;
        return;
      }
      perDay[i].scheduled++;
      if (cell.conflict && !d.finished) clash = true;
    });
    if (lacksShift) missing++;
    if (clash) clashes++;
  }
  return { people: rows.length, missing, clashes, perDay };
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
    const [sets, links, personLinks, holidayRows] = await Promise.all([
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
        .select({ ruleSetId: rule_set_employees.rule_set_id, employeeId: rule_set_employees.employee_id })
        .from(rule_set_employees)
        .where(eq(rule_set_employees.organization_id, organizationId)),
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
      employeeIds: personLinks.filter((l) => l.ruleSetId === s.id).map((l) => l.employeeId),
    }));
    const holidaysByRuleSet = new Map<string, typeof holidayRows>();
    for (const h of holidayRows) {
      holidaysByRuleSet.set(h.ruleSetId, [...(holidaysByRuleSet.get(h.ruleSetId) ?? []), h]);
    }
    return { ruleSets, holidaysByRuleSet };
  }

  /**
   * Weekend / holiday type of every date for each person, from that person's own rule set
   * (personal, then group, then department, then Global; holidays are not inherited). Used by the preview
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

  /**
   * Today's shift of each listed person, for the employee list. Same rules as the calendar
   * (assignments, weekends, holidays, employment dates), limited to people in the viewer's data access.
   */
  async shiftsToday(organizationId: string, scope: ResolvedScope, employeeIds: string[]) {
    const ids = [...new Set(employeeIds)].slice(0, 100);
    if (ids.length === 0) return [];
    const [org] = await this.db.select({ tz: organizations.default_timezone }).from(organizations).where(eq(organizations.id, organizationId));
    const date = localDateOf(new Date(), org?.tz || "Asia/Dubai");
    const emps = await this.db
      .select({
        id: employees.id,
        code: employees.employee_code,
        first: employees.first_name,
        last: employees.last_name,
        departmentId: employees.department_id,
        departmentName: departments.name,
        branchName: branches.name,
        joinDate: employees.join_date,
        endDate: employees.end_date,
      })
      .from(employees)
      .innerJoin(departments, eq(departments.id, employees.department_id))
      .innerJoin(branches, eq(branches.id, departments.branch_id))
      .where(and(eq(employees.organization_id, organizationId), inArray(employees.id, ids), employeeWhere(scope)));
    const { rows, shiftOf } = await this.buildRows(organizationId, emps, [date]);
    return rows.map((r) => {
      const cell = r.cells[0];
      const day = r.days[0];
      const shift = cell ? shiftOf(cell.shiftId) : null;
      return {
        employeeId: r.employeeId,
        date,
        shift: shift ? { name: shift.name, startTime: shift.startTime, endTime: shift.endTime } : null,
        dayType: day.dayType,
        holidayName: day.holidayName,
        employed: day.employed,
        conflict: cell?.conflict ?? false,
      };
    });
  }

  async preview(organizationId: string, scope: ResolvedScope, q: PreviewQueryDto) {
    if (!isRealDate(q.from) || !isRealDate(q.to)) throw new BadRequestException("Enter valid dates.");
    if (q.to < q.from) throw new BadRequestException("End date cannot be before the start date.");

    const dates: string[] = [];
    for (let d = q.from; d <= q.to && dates.length <= MAX_DAYS; d = addDays(d, 1)) dates.push(d);
    if (dates.length > MAX_DAYS) {
      throw new BadRequestException(`Choose a range of at most ${MAX_DAYS} days.`);
    }

    // Part of a name or code, with LIKE wildcards escaped so they match literally.
    const search = q.search?.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
    const like = search ? `%${search}%` : null;
    // Only people within the person's data access, narrowed by the chosen filters.
    const where = and(
      eq(employees.organization_id, organizationId),
      sql`${employees.status} != 'TERMINATED'`,
      employeeWhere(scope),
      q.branchId ? eq(employees.branch_id, q.branchId) : undefined,
      q.departmentId ? eq(employees.department_id, q.departmentId) : undefined,
      q.employeeId ? eq(employees.id, q.employeeId) : undefined,
      like
        ? sql`(concat_ws(' ', ${employees.first_name}, ${employees.last_name}) ILIKE ${like} OR ${employees.employee_code} ILIKE ${like})`
        : undefined
    );

    const [{ people }] = await this.db
      .select({ people: sql<number>`count(*)::int` })
      .from(employees)
      .where(where);
    const countAll = people * dates.length <= MAX_COUNTED_CELLS;
    const attention = q.attention === "true";
    if (attention && !countAll) {
      throw new BadRequestException("Too many people to check at once. Pick a branch or department first.");
    }

    const listed = this.db
      .select({
        id: employees.id,
        code: employees.employee_code,
        first: employees.first_name,
        last: employees.last_name,
        departmentId: employees.department_id,
        departmentName: departments.name,
        branchName: branches.name,
        joinDate: employees.join_date,
        endDate: employees.end_date,
      })
      .from(employees)
      .innerJoin(departments, eq(departments.id, employees.department_id))
      .innerJoin(branches, eq(branches.id, departments.branch_id))
      .where(where)
      // The calendar groups people by department, so each department's people stay together
      // (by id too: two branches can have a department with the same name).
      .orderBy(
        asc(sql`lower(${departments.name})`),
        asc(sql`lower(${branches.name})`),
        asc(departments.id),
        asc(sql`lower(${employees.first_name})`),
        asc(employees.employee_code),
        asc(employees.id)
      );
    const offset = (q.page - 1) * q.pageSize;
    const emps = countAll ? await listed : await listed.limit(q.pageSize).offset(offset);

    const { rows, shiftOf } = await this.buildRows(organizationId, emps, dates);

    let pageRows = rows;
    let total = people;
    let summary: PreviewSummary | null = null;
    if (countAll) {
      summary = summarize(rows, dates.length);
      const shown = attention ? rows.filter(needsAttention) : rows;
      total = shown.length;
      pageRows = shown.slice(offset, offset + q.pageSize);
    }

    const used = new Set(pageRows.flatMap((r) => r.cells.flatMap((c) => (c ? [c.shiftId] : []))));
    return {
      from: q.from,
      to: q.to,
      page: q.page,
      pageSize: q.pageSize,
      /** People in the list (after the attention filter), for paging. */
      total,
      // Plain dates for the header. Weekends and holidays differ per employee (see each row's days).
      days: dates.map((date) => ({ date, weekday: weekdayOf(date) })),
      /** The shifts on this page, earliest start first. */
      shifts: [...used].map(shiftOf).sort((a, b) => a.startTime.localeCompare(b.startTime) || a.name.localeCompare(b.name)),
      /** Null when too many people match to count them all: narrow by branch or department. */
      summary,
      employees: pageRows,
    };
  }

  /**
   * Each person's day types and shift per date. Finished days come from the locked record; the
   * rest are worked out from the current assignments. Days outside the employment dates get no
   * shift, as in attendance.
   */
  private async buildRows(organizationId: string, emps: PreviewEmployee[], dates: string[]) {
    const from = dates[0];
    const to = dates[dates.length - 1];
    const ids = emps.map((e) => e.id);

    const [groupRows, recordedRows] = await Promise.all([
      ids.length
        ? this.db
            .select({ employeeId: employee_group_members.employee_id, groupId: employee_group_members.employee_group_id })
            .from(employee_group_members)
            .where(and(eq(employee_group_members.organization_id, organizationId), inArray(employee_group_members.employee_id, ids)))
        : Promise.resolve([]),
      // Finished days are shown from the locked record, not from today's settings.
      ids.length
        ? this.db
            .select()
            .from(roster_days)
            .where(
              and(
                eq(roster_days.organization_id, organizationId),
                inArray(roster_days.employee_id, ids),
                sql`${roster_days.work_date} >= ${from}`,
                sql`${roster_days.work_date} <= ${to}`
              )
            )
        : Promise.resolve([]),
    ]);
    const groupsByEmployee = new Map<string, string[]>();
    for (const m of groupRows) {
      const list = groupsByEmployee.get(m.employeeId);
      if (list) list.push(m.groupId);
      else groupsByEmployee.set(m.employeeId, [m.groupId]);
    }
    const recorded = new Map(recordedRows.map((r) => [`${r.employee_id}|${r.work_date}`, r]));
    const [orgRow] = await this.db.select({ tz: organizations.default_timezone }).from(organizations).where(eq(organizations.id, organizationId));
    const today = localDateOf(new Date(), orgRow?.tz || "Asia/Dubai");
    const departmentIds = [...new Set(emps.map((e) => e.departmentId))];
    const groupIds = [...new Set(groupRows.map((m) => m.groupId))];

    // Only assignments that overlap the range and target someone listed.
    const [calendar, assignmentRows, shifts] = await Promise.all([
      this.dayCalendar(organizationId, dates),
      ids.length
        ? this.db
            .select()
            .from(schedule_assignments)
            .where(
              and(
                eq(schedule_assignments.organization_id, organizationId),
                sql`${schedule_assignments.start_date} <= ${to}`,
                sql`(${schedule_assignments.end_date} IS NULL OR ${schedule_assignments.end_date} >= ${from})`,
                or(
                  inArray(schedule_assignments.employee_id, ids),
                  inArray(schedule_assignments.department_id, departmentIds),
                  groupIds.length ? inArray(schedule_assignments.employee_group_id, groupIds) : undefined
                )
              )
            )
        : Promise.resolve([]),
      this.shiftsService.listShifts(organizationId),
    ]);

    const shiftById = new Map(shifts.map((s) => [s.id, s]));
    const shown = new Map<string, PreviewShift>(
      shifts.map((s, i) => [
        s.id,
        { id: s.id, name: s.name, startTime: s.startTime, endTime: s.endTime, crossesMidnight: s.crossesMidnight, colorIndex: i },
      ])
    );
    const liveByLook = new Map(shifts.map((s) => [`${s.name}|${s.startTime}|${s.endTime}`, s.id]));
    const colorByName = new Map(shifts.map((s, i) => [s.name, i]));
    /** The shift a locked day recorded: the live one when it has not changed since, else a stand-in with the old hours. */
    const recordedShiftId = (name: string, start: string, end: string, crossesMidnight: boolean) => {
      const look = `${name}|${start}|${end}`;
      const live = liveByLook.get(look);
      if (live) return live;
      const id = `rec:${look}`;
      if (!shown.has(id)) {
        shown.set(id, { id, name, startTime: start, endTime: end, crossesMidnight, colorIndex: colorByName.get(name) ?? -1 });
      }
      return id;
    };

    /** The shift id a live cell uses: the shift itself, or a stand-in when that weekday works other hours. */
    const liveShiftId = (shiftId: string, date: string, anchor: string) => {
      const s = shiftById.get(shiftId);
      if (!s) return shiftId;
      const h = hoursOn(anchorShift(s, anchor), date);
      if (h.timeTableId === s.timeTableId) return shiftId;
      const id = `${shiftId}~${h.timeTableId}`;
      if (!shown.has(id)) {
        shown.set(id, { id, name: s.name, startTime: h.startTime, endTime: h.endTime, crossesMidnight: h.crossesMidnight, colorIndex: colorByName.get(s.name) ?? -1 });
      }
      return id;
    };

    // Assignments by who they target, so each person only looks at their own.
    const byTarget = new Map<string, AssignmentRule[]>();
    for (const r of assignmentRows) {
      const rule: AssignmentRule = {
        id: r.id,
        shiftId: r.shift_id,
        targetType: r.target_type,
        targetId: (r.department_id ?? r.employee_group_id ?? r.employee_id) as string,
        startDate: r.start_date,
        endDate: r.end_date,
      };
      const list = byTarget.get(rule.targetId);
      if (list) list.push(rule);
      else byTarget.set(rule.targetId, [rule]);
    }
    const applies = (a: AssignmentRule, d: string) => {
      const s = shiftById.get(a.shiftId);
      return !!s && shiftAppliesOn(anchorShift(s, a.startDate), d);
    };

    const rows = emps.map((e): PreviewRow => {
      const memberOf = groupsByEmployee.get(e.id) ?? [];
      const ctx: EmployeeContext = { employeeId: e.id, departmentId: e.departmentId, groupIds: memberOf };
      const mine = [e.id, e.departmentId, ...memberOf].flatMap((t) => byTarget.get(t) ?? []);
      const ruleSet = calendar.ruleSetFor(ctx);
      const days: PreviewRowDay[] = [];
      const cells: (PreviewCell | null)[] = [];
      for (const d of calendar.daysFor(ruleSet)) {
        const employed = (!e.joinDate || d.date >= e.joinDate) && (!e.endDate || d.date <= e.endDate);
        const rec = recorded.get(`${e.id}|${d.date}`);
        // A locked day keeps the day type it was recorded with.
        days.push(
          rec
            ? { dayType: rec.day_type as DayType, holidayName: rec.holiday_name, employed, finished: d.date < today }
            : { dayType: d.dayType, holidayName: d.holidayName, employed, finished: d.date < today }
        );
        if (!employed) {
          cells.push(null);
        } else if (rec) {
          cells.push(
            rec.shift_name && rec.start_time && rec.end_time
              ? {
                  shiftId: recordedShiftId(rec.shift_name, rec.start_time.slice(0, 5), rec.end_time.slice(0, 5), rec.crosses_midnight ?? false),
                  via: (rec.assigned_via ?? "EMPLOYEE") as AssignmentTargetType,
                  conflict: rec.conflict,
                  recorded: true,
                }
              : null
          );
        } else {
          const match = resolveAssignment(mine, ctx, d.date, applies);
          cells.push(
            match
              ? {
                  shiftId: liveShiftId(match.shiftId, d.date, match.startDate),
                  via: match.targetType as AssignmentTargetType,
                  // Another assignment at the same level also applies: the setup is ambiguous.
                  conflict: findCompetingAssignments(mine, ctx, d.date, match, applies).length > 0,
                  recorded: false,
                }
              : null
          );
        }
      }
      return {
        employeeId: e.id,
        name: `${e.first}${e.last ? " " + e.last : ""}`,
        code: e.code,
        department: { id: e.departmentId, name: e.departmentName, branchName: e.branchName },
        ruleSet: ruleSet
          ? { id: ruleSet.id, name: ruleSet.name, scope: ruleSet.scope, weekendColor: ruleSet.weekendColor }
          : null,
        days,
        cells,
      };
    });

    return { rows, shiftOf: (id: string) => shown.get(id)! };
  }
}
