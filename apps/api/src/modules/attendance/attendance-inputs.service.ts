import { Injectable } from "@nestjs/common";
import {
  branches,
  employee_group_members,
  employees,
  holidays,
  organizations,
  punches,
  requests,
  roster_days,
  rule_set_departments,
  rule_set_employees,
  rule_sets,
  schedule_assignments,
  and,
  eq,
  inArray,
  sql,
  type RosterDay,
  type RuleSet,
} from "@biometric/db";
import { anchorShift, addDays, dayTypeFor, localDateOf, lockedBefore, resolveAssignment, resolveRuleSet, shiftAppliesOn, zonedTimeToUtc, type AssignmentRule, type AttendanceInput, type ResolvableRuleSet, type ShiftDay, type ShiftRule, hoursOn } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { ShiftsService } from "../shifts/shifts.service";
import { toSettings } from "../rules/rules.mapper";
import type { DbOrTx } from "../attendance-queue/recalc-queue.service";

interface SnapshotEmployee {
  id: string;
  branchId: string;
  departmentId: string;
  joinDate: string | null;
  endDate: string | null;
  groupIds: string[];
}

type SnapshotRuleSet = ResolvableRuleSet & { name: string; row: RuleSet };

/**
 * Everything about a company that the engine needs for a batch of days, loaded once:
 * employees, rule sets and holidays, shifts and assignments, branch time zones and the
 * locked roster. Only punches and requests are read per day (inside the day's lock).
 */
export interface OrgSnapshot {
  organizationId: string;
  defaultTimeZone: string;
  /** First open day: earlier days are in a locked period and are never saved again. Null: no lock. */
  lockedBefore: string | null;
  employees: Map<string, SnapshotEmployee>;
  branchTimeZone: Map<string, string>;
  ruleSets: SnapshotRuleSet[];
  holidaysByRuleSet: Map<string, { name: string; startDate: string; endDate: string }[]>;
  shifts: Map<string, { name: string; rule: ShiftRule; dayFor: (date: string, anchor: string) => Omit<ShiftDay, "shiftId" | "shiftName"> }>;
  assignments: AssignmentRule[];
  roster: Map<string, RosterDay>;
}

/** One employee-day ready for computeDay, plus what gets copied onto the saved row. */
export interface DayInputs {
  input: AttendanceInput;
  branchId: string;
  departmentId: string;
  /** Shift id to save: only one that still exists (a locked roster may name a deleted shift). */
  shiftId: string | null;
  fromRoster: boolean;
}

const hhmm = (t: string) => t.slice(0, 5);

/** Loads the inputs of the attendance engine. */
@Injectable()
export class AttendanceInputsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly shiftsService: ShiftsService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** Company data for these employees between `from` and `to` (one day of margin each side). */
  async snapshot(organizationId: string, employeeIds: string[], from: string, to: string): Promise<OrgSnapshot> {
    const lo = addDays(from, -1);
    const hi = addDays(to, 1);
    const ids = employeeIds.length ? employeeIds : ["00000000-0000-0000-0000-000000000000"];

    const [org, branchRows, emps, members, setRows, links, personLinks, holidayRows, assignmentRows, rosterRows, shiftList, tables] =
      await Promise.all([
        this.db
          .select({ tz: organizations.default_timezone, lockDay: organizations.attendance_lock_day })
          .from(organizations)
          .where(eq(organizations.id, organizationId))
          .then((r) => r[0]),
        this.db
          .select({ id: branches.id, tz: branches.timezone })
          .from(branches)
          .where(eq(branches.organization_id, organizationId)),
        this.db
          .select({
            id: employees.id,
            branchId: employees.branch_id,
            departmentId: employees.department_id,
            joinDate: employees.join_date,
            endDate: employees.end_date,
          })
          .from(employees)
          .where(and(eq(employees.organization_id, organizationId), inArray(employees.id, ids))),
        this.db
          .select({ employeeId: employee_group_members.employee_id, groupId: employee_group_members.employee_group_id })
          .from(employee_group_members)
          .where(
            and(eq(employee_group_members.organization_id, organizationId), inArray(employee_group_members.employee_id, ids))
          ),
        this.db.select().from(rule_sets).where(eq(rule_sets.organization_id, organizationId)),
        this.db
          .select({ ruleSetId: rule_set_departments.rule_set_id, departmentId: rule_set_departments.department_id })
          .from(rule_set_departments)
          .where(eq(rule_set_departments.organization_id, organizationId)),
        this.db
          .select({ ruleSetId: rule_set_employees.rule_set_id, employeeId: rule_set_employees.employee_id })
          .from(rule_set_employees)
          .where(
            and(eq(rule_set_employees.organization_id, organizationId), inArray(rule_set_employees.employee_id, ids))
          ),
        this.db
          .select({
            ruleSetId: holidays.rule_set_id,
            name: holidays.name,
            startDate: holidays.start_date,
            endDate: holidays.end_date,
          })
          .from(holidays)
          .where(
            and(eq(holidays.organization_id, organizationId), sql`${holidays.start_date} <= ${hi}`, sql`${holidays.end_date} >= ${lo}`)
          ),
        this.db
          .select()
          .from(schedule_assignments)
          .where(
            and(
              eq(schedule_assignments.organization_id, organizationId),
              sql`${schedule_assignments.start_date} <= ${hi}`,
              sql`(${schedule_assignments.end_date} IS NULL OR ${schedule_assignments.end_date} >= ${lo})`
            )
          ),
        this.db
          .select()
          .from(roster_days)
          .where(
            and(
              eq(roster_days.organization_id, organizationId),
              inArray(roster_days.employee_id, ids),
              sql`${roster_days.work_date} >= ${lo}`,
              sql`${roster_days.work_date} <= ${hi}`
            )
          ),
        this.shiftsService.listShifts(organizationId),
        this.shiftsService.listTimeTables(organizationId),
      ]);

    const groupsOf = new Map<string, string[]>();
    for (const m of members) groupsOf.set(m.employeeId, [...(groupsOf.get(m.employeeId) ?? []), m.groupId]);

    const holidaysByRuleSet = new Map<string, { name: string; startDate: string; endDate: string }[]>();
    for (const h of holidayRows) holidaysByRuleSet.set(h.ruleSetId, [...(holidaysByRuleSet.get(h.ruleSetId) ?? []), h]);

    const breaksOf = new Map(tables.map((t) => [t.id, t.breaks.map((b) => ({ startTime: b.startTime, endTime: b.endTime }))]));

    return {
      organizationId,
      defaultTimeZone: org?.tz ?? "UTC",
      lockedBefore: lockedBefore(localDateOf(new Date(), org?.tz || "UTC"), org?.lockDay ?? null),
      employees: new Map(emps.map((e) => [e.id, { ...e, groupIds: groupsOf.get(e.id) ?? [] }])),
      branchTimeZone: new Map(branchRows.map((b) => [b.id, b.tz])),
      ruleSets: setRows.map((row) => ({
        id: row.id,
        name: row.name,
        scope: row.scope,
        isActive: row.is_active,
        employeeGroupId: row.employee_group_id,
        departmentIds: links.filter((l) => l.ruleSetId === row.id).map((l) => l.departmentId),
        employeeIds: personLinks.filter((l) => l.ruleSetId === row.id).map((l) => l.employeeId),
        createdAt: row.created_at.toISOString(),
        row,
      })),
      holidaysByRuleSet,
      shifts: new Map(
        shiftList.map((s) => [
          s.id,
          {
            name: s.name,
            rule: { periodType: s.periodType, weeks: s.weeks, weekdays: s.weekdays, cycle: s.cycle },
            // The hours of a weekday that has its own time table, else the shift's own.
            dayFor: (date: string, anchor: string) => {
              const h = hoursOn(anchorShift(s, anchor), date);
              return {
                timeTable: {
                  startTime: h.startTime,
                  endTime: h.endTime,
                  crossesMidnight: h.crossesMidnight,
                  checkInStart: h.checkInStart,
                  checkInEnd: h.checkInEnd,
                  checkOutStart: h.checkOutStart,
                  checkOutEnd: h.checkOutEnd,
                  leaveFrom: h.leaveFrom,
                  fullDayMinutes: h.fullDayMinutes,
                  halfDayMinutes: h.halfDayMinutes,
                  flexible: h.flexible,
                  clockInRequired: h.clockInRequired,
                  dayHoursRequired: h.dayHoursRequired,
                  clockOutRequired: h.clockOutRequired,
                  unscheduled: h.unscheduled,
                },
                breaks: breaksOf.get(h.timeTableId) ?? [],
              };
            },
          },
        ])
      ),
      assignments: assignmentRows.map((r) => ({
        id: r.id,
        shiftId: r.shift_id,
        targetType: r.target_type,
        targetId: (r.department_id ?? r.employee_group_id ?? r.employee_id) as string,
        startDate: r.start_date,
        endDate: r.end_date,
      })),
      roster: new Map(rosterRows.map((r) => [`${r.employee_id}|${r.work_date}`, r])),
    };
  }

  /**
   * The shift on a date: from the locked roster when the day was locked (so later shift
   * edits never change the past), otherwise worked out from today's assignments.
   */
  private shiftOn(snap: OrgSnapshot, emp: SnapshotEmployee, date: string): ShiftDay | null {
    const rec = snap.roster.get(`${emp.id}|${date}`);
    if (rec) {
      if (!rec.shift_name || !rec.start_time || !rec.end_time) return null;
      return {
        shiftId: rec.shift_id,
        shiftName: rec.shift_name,
        timeTable: {
          startTime: hhmm(rec.start_time),
          endTime: hhmm(rec.end_time),
          crossesMidnight: rec.crosses_midnight ?? false,
          checkInStart: rec.checkin_start ? hhmm(rec.checkin_start) : null,
          checkInEnd: rec.checkin_end ? hhmm(rec.checkin_end) : null,
          checkOutStart: rec.checkout_start ? hhmm(rec.checkout_start) : null,
          checkOutEnd: rec.checkout_end ? hhmm(rec.checkout_end) : null,
          leaveFrom: rec.leave_from ? hhmm(rec.leave_from) : null,
          fullDayMinutes: rec.full_day_minutes,
          halfDayMinutes: rec.half_day_minutes,
          flexible: rec.is_flexible,
          clockInRequired: rec.clock_in_required ?? true,
          dayHoursRequired: rec.day_hours_required ?? true,
          clockOutRequired: rec.clock_out_required ?? true,
          unscheduled: rec.unscheduled_time ?? null,
        },
        breaks: rec.breaks.map((b) => ({ startTime: hhmm(b.startTime), endTime: hhmm(b.endTime) })),
      };
    }
    const ctx = { employeeId: emp.id, departmentId: emp.departmentId, groupIds: emp.groupIds };
    const applies = (a: AssignmentRule, d: string) => {
      const s = snap.shifts.get(a.shiftId);
      return !!s && shiftAppliesOn(anchorShift(s.rule, a.startDate), d);
    };
    const match = resolveAssignment(snap.assignments, ctx, date, applies);
    const shift = match ? snap.shifts.get(match.shiftId) : undefined;
    return match && shift ? { shiftId: match.shiftId, shiftName: shift.name, ...shift.dayFor(date, match.startDate) } : null;
  }

  /** Builds one employee-day. Punches and requests are read through `db` (the day's transaction). */
  async loadDay(db: DbOrTx, snap: OrgSnapshot, employeeId: string, workDate: string, now: Date): Promise<DayInputs | null> {
    const emp = snap.employees.get(employeeId);
    if (!emp) return null;

    // Branch, department and groups as they were that day (locked roster), else as they are now.
    const rec = snap.roster.get(`${emp.id}|${workDate}`);
    const branchId = rec?.branch_id ?? emp.branchId;
    const departmentId = rec?.department_id ?? emp.departmentId;
    const groupIds = rec ? rec.group_ids : emp.groupIds;
    const timeZone = snap.branchTimeZone.get(branchId) ?? snap.defaultTimeZone;

    // Rules, weekends and holidays are always today's settings, so a rule change reaches back.
    const ruleSet = resolveRuleSet(snap.ruleSets, { employeeId: emp.id, departmentId, groupIds });
    const settings = ruleSet ? toSettings(ruleSet.row) : null;
    const { dayType, holidayName } = dayTypeFor(
      settings?.weekendDays ?? [],
      ruleSet ? (snap.holidaysByRuleSet.get(ruleSet.id) ?? []) : [],
      workDate
    );

    const from = zonedTimeToUtc(addDays(workDate, -1), "00:00", timeZone);
    const to = zonedTimeToUtc(addDays(workDate, 2), "00:00", timeZone);
    const [punchRows, requestRows] = await Promise.all([
      db
        .select({
          id: punches.id,
          at: punches.punched_at,
          state: punches.punch_state,
          source: punches.source,
          requestStatus: requests.status,
        })
        .from(punches)
        .leftJoin(requests, eq(punches.request_id, requests.id))
        .where(
          and(
            eq(punches.organization_id, snap.organizationId),
            eq(punches.employee_id, emp.id),
            sql`${punches.punched_at} >= ${from.toISOString()}`,
            sql`${punches.punched_at} < ${to.toISOString()}`
          )
        ),
      db
        .select({ id: requests.id, type: requests.type, startAt: requests.start_at, endAt: requests.end_at })
        .from(requests)
        .where(
          and(
            eq(requests.organization_id, snap.organizationId),
            eq(requests.employee_id, emp.id),
            eq(requests.status, "APPROVED"),
            inArray(requests.type, ["LEAVE", "OVERTIME", "TRAINING"]),
            sql`${requests.start_at} < ${to.toISOString()}`,
            sql`${requests.end_at} > ${from.toISOString()}`
          )
        ),
    ]);

    const day = this.shiftOn(snap, emp, workDate);
    return {
      branchId,
      departmentId,
      shiftId: day?.shiftId && snap.shifts.has(day.shiftId) ? day.shiftId : null,
      fromRoster: !!rec,
      input: {
        workDate,
        timeZone,
        now,
        employee: { joinDate: emp.joinDate, endDate: emp.endDate },
        shifts: {
          prev: this.shiftOn(snap, emp, addDays(workDate, -1)),
          day,
          next: this.shiftOn(snap, emp, addDays(workDate, 1)),
        },
        dayType,
        holidayName,
        ruleSetId: ruleSet?.id ?? null,
        ruleSetName: ruleSet?.name ?? null,
        rules: settings,
        punches: punchRows,
        requests: requestRows
          .filter((r) => r.startAt && r.endAt)
          .map((r) => ({
            id: r.id,
            type: r.type as "LEAVE" | "OVERTIME" | "TRAINING",
            startAt: r.startAt as Date,
            endAt: r.endAt as Date,
          })),
      },
    };
  }
}
