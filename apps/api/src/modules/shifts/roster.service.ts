import { Injectable, BadRequestException, NotFoundException } from "@nestjs/common";
import {
  roster_days,
  schedule_assignments,
  employees,
  employee_group_members,
  organizations,
  eq,
  and,
  asc,
  sql,
  type NewRosterDay,
} from "@biometric/db";
import { anchorShift, addDays, findCompetingAssignments, localDateOf, resolveAssignment, shiftAppliesOn, type AssignmentRule, hoursOn } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { inIds } from "../../common/scope/scope-filter";
import { ShiftsService } from "./shifts.service";
import { PreviewService } from "./preview.service";

/** Days locked in one pass. */
const CHUNK_DAYS = 31;
/** How far back the first-ever lock reaches (older days have nothing recorded to protect). */
const MAX_BACKFILL_DAYS = 366;
const INSERT_CHUNK = 500;
const MAX_HISTORY_DAYS = 93;

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

const isRealDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/**
 * The locked daily record. Once a day is over, what applied to each employee that day is copied
 * into roster_days (shift, hours, breaks, weekend/holiday, department, groups) and never changes,
 * so payroll and history do not move when shifts, time tables, breaks or memberships are edited.
 *
 * Days are locked three ways: every night (RosterLockScheduler), before any edit that could change
 * them (RosterLockInterceptor), and on demand (POST /shifts/roster/lock). Locking only ever
 * inserts: a day that is already locked is skipped, never rewritten.
 */
@Injectable()
export class RosterService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly shiftsService: ShiftsService,
    private readonly previewService: PreviewService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  private async timeZone(organizationId: string): Promise<string> {
    const [org] = await this.db
      .select({ tz: organizations.default_timezone })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);
    return org?.tz || "Asia/Dubai";
  }

  /** Today's date in the company's time zone. */
  async today(organizationId: string): Promise<string> {
    return localDateOf(new Date(), await this.timeZone(organizationId));
  }

  /** The last day that is over (and therefore must be locked). */
  async yesterday(organizationId: string): Promise<string> {
    return addDays(await this.today(organizationId), -1);
  }

  /** Called before any change to shifts, time tables, breaks or assignments. */
  async lockBeforeChange(organizationId: string) {
    await this.lockThrough(organizationId, await this.yesterday(organizationId));
  }

  /** Locks every finished day up to and including `through` that is not locked yet. */
  async lockThrough(organizationId: string, through: string): Promise<{ days: number; rows: number }> {
    const [{ last }] = await this.db
      .select({ last: sql<string | null>`to_char(max(${roster_days.work_date}), 'YYYY-MM-DD')` })
      .from(roster_days)
      .where(eq(roster_days.organization_id, organizationId));

    let start: string;
    if (last) {
      start = addDays(last, 1);
    } else {
      const [{ first }] = await this.db
        .select({ first: sql<string | null>`to_char(min(${schedule_assignments.start_date}), 'YYYY-MM-DD')` })
        .from(schedule_assignments)
        .where(eq(schedule_assignments.organization_id, organizationId));
      if (!first) return { days: 0, rows: 0 }; // no shifts were ever assigned: nothing to protect
      const earliest = addDays(through, -(MAX_BACKFILL_DAYS - 1));
      start = first > earliest ? first : earliest;
    }

    let days = 0;
    let rows = 0;
    for (let from = start; from <= through; from = addDays(from, CHUNK_DAYS)) {
      const chunkEnd = addDays(from, CHUNK_DAYS - 1);
      const to = chunkEnd < through ? chunkEnd : through;
      rows += await this.lockRange(organizationId, from, to);
      days += Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
    }
    return { days, rows };
  }

  /** Resolves and stores every employee's day for from..to (inclusive). Skips days already locked. */
  private async lockRange(organizationId: string, from: string, to: string): Promise<number> {
    const dates: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d);

    const emps = await this.db
      .select({
        id: employees.id,
        branchId: employees.branch_id,
        departmentId: employees.department_id,
        joinDate: employees.join_date,
        endDate: employees.end_date,
      })
      .from(employees)
      .where(and(eq(employees.organization_id, organizationId), sql`${employees.status} != 'TERMINATED'`));
    if (emps.length === 0) return 0;

    const [memberships, assignmentRows, shifts, tables, calendar] = await Promise.all([
      this.db
        .select({
          employeeId: employee_group_members.employee_id,
          groupId: employee_group_members.employee_group_id,
        })
        .from(employee_group_members)
        .where(eq(employee_group_members.organization_id, organizationId)),
      this.db
        .select()
        .from(schedule_assignments)
        .where(
          and(
            eq(schedule_assignments.organization_id, organizationId),
            sql`${schedule_assignments.start_date} <= ${to}`,
            sql`(${schedule_assignments.end_date} IS NULL OR ${schedule_assignments.end_date} >= ${from})`
          )
        ),
      this.shiftsService.listShifts(organizationId),
      this.shiftsService.listTimeTables(organizationId),
      this.previewService.dayCalendar(organizationId, dates),
    ]);

    const shiftById = new Map(shifts.map((s) => [s.id, s]));
    const breaksByTable = new Map(
      tables.map((t) => [
        t.id,
        t.breaks.map((b) => ({ name: b.name, startTime: b.startTime, endTime: b.endTime })),
      ])
    );
    const groupsByEmployee = new Map<string, string[]>();
    for (const m of memberships) {
      groupsByEmployee.set(m.employeeId, [...(groupsByEmployee.get(m.employeeId) ?? []), m.groupId]);
    }
    const rules: AssignmentRule[] = assignmentRows.map((r) => ({
      id: r.id,
      shiftId: r.shift_id,
      targetType: r.target_type,
      targetId: (r.department_id ?? r.employee_group_id ?? r.employee_id) as string,
      startDate: r.start_date,
      endDate: r.end_date,
      temporary: r.is_temporary,
    }));
    const applies = (a: AssignmentRule, d: string) => {
      const s = shiftById.get(a.shiftId);
      return !!s && shiftAppliesOn(anchorShift(s, a.startDate), d);
    };

    const rows: NewRosterDay[] = [];
    for (const e of emps) {
      const groupIds = groupsByEmployee.get(e.id) ?? [];
      const ctx = { employeeId: e.id, departmentId: e.departmentId, groupIds };
      // Weekends come from the person's own rule set, holidays from those that name them.
      for (const day of calendar.daysFor(ctx)) {
        if ((e.joinDate && day.date < e.joinDate) || (e.endDate && day.date > e.endDate)) continue;
        const match = resolveAssignment(rules, ctx, day.date, applies);
        const shift = match ? shiftById.get(match.shiftId) : undefined;
        // A weekday with its own time table is locked with those hours.
        const h = shift && match ? hoursOn(anchorShift(shift, match.startDate), day.date) : null;
        rows.push({
          organization_id: organizationId,
          employee_id: e.id,
          work_date: day.date,
          assignment_id: match?.id ?? null,
          shift_id: shift?.id ?? null,
          shift_name: shift?.name ?? null,
          assigned_via: shift && match ? match.targetType : null,
          period_type: shift?.periodType ?? null,
          start_time: h?.startTime ?? null,
          end_time: h?.endTime ?? null,
          crosses_midnight: h?.crossesMidnight ?? null,
          checkin_start: h?.checkInStart ?? null,
          checkin_end: h?.checkInEnd ?? null,
          checkout_start: h?.checkOutStart ?? null,
          checkout_end: h?.checkOutEnd ?? null,
          leave_from: h?.leaveFrom ?? null,
          full_day_minutes: h?.fullDayMinutes ?? null,
          half_day_minutes: h?.halfDayMinutes ?? null,
          is_flexible: h?.flexible ?? false,
          clock_in_required: h?.clockInRequired ?? true,
          day_hours_required: h?.dayHoursRequired ?? true,
          clock_out_required: h?.clockOutRequired ?? true,
          unscheduled_time: h?.unscheduled ?? null,
          breaks: h ? breaksByTable.get(h.timeTableId) ?? [] : [],
          day_type: day.dayType,
          holiday_name: day.holidayName,
          branch_id: e.branchId,
          department_id: e.departmentId,
          group_ids: groupIds,
          conflict: match ? findCompetingAssignments(rules, ctx, day.date, match, applies).length > 0 : false,
        });
      }
    }

    let inserted = 0;
    for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
      const saved = await this.db
        .insert(roster_days)
        .values(rows.slice(i, i + INSERT_CHUNK))
        .onConflictDoNothing({ target: [roster_days.employee_id, roster_days.work_date] })
        .returning({ id: roster_days.id });
      inserted += saved.length;
    }
    return inserted;
  }

  /** The locked record for one employee and day, or null when that day is not locked. */
  async recordedDay(organizationId: string, employeeId: string, date: string) {
    const [row] = await this.db
      .select()
      .from(roster_days)
      .where(
        and(
          eq(roster_days.organization_id, organizationId),
          eq(roster_days.employee_id, employeeId),
          eq(roster_days.work_date, date)
        )
      )
      .limit(1);
    return row ?? null;
  }

  /** Locked days for one employee, oldest first. */
  async history(
    organizationId: string,
    employeeId: string,
    from: string,
    to: string,
    branchScope: string[] | null
  ) {
    if (!isRealDate(from) || !isRealDate(to)) throw new BadRequestException("Enter valid dates.");
    if (to < from) throw new BadRequestException("End date cannot be before the start date.");
    if (addDays(from, MAX_HISTORY_DAYS - 1) < to) {
      throw new BadRequestException(`Choose a range of at most ${MAX_HISTORY_DAYS} days.`);
    }
    const [emp] = await this.db
      .select({ id: employees.id })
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

    const rows = await this.db
      .select()
      .from(roster_days)
      .where(
        and(
          eq(roster_days.organization_id, organizationId),
          eq(roster_days.employee_id, employeeId),
          sql`${roster_days.work_date} >= ${from}`,
          sql`${roster_days.work_date} <= ${to}`
        )
      )
      .orderBy(asc(roster_days.work_date));
    const [{ last }] = await this.db
      .select({ last: sql<string | null>`to_char(max(${roster_days.work_date}), 'YYYY-MM-DD')` })
      .from(roster_days)
      .where(eq(roster_days.organization_id, organizationId));

    return {
      from,
      to,
      lockedThrough: last,
      days: rows.map((r) => ({
        date: r.work_date,
        shiftName: r.shift_name,
        startTime: hhmm(r.start_time),
        endTime: hhmm(r.end_time),
        crossesMidnight: r.crosses_midnight,
        assignedVia: r.assigned_via,
        dayType: r.day_type,
        holidayName: r.holiday_name,
        conflict: r.conflict,
        lockedAt: r.locked_at,
      })),
    };
  }
}
