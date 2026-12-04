import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import {
  attendance_recalc_queue,
  attendance_sweeps,
  audit_logs,
  branches,
  daily_attendances,
  departments,
  employees,
  organizations,
  shifts,
  and,
  asc,
  desc,
  eq,
  inArray,
  sql,
} from "@biometric/db";
import {
  MAX_ATTENDANCE_RANGE_DAYS,
  daysBetween,
  isRealDate,
  localDateOf,
  localTimeOf,
  lockProblem,
  sameResult,
  validateLockDay,
  type AttendanceLock,
  type AttendanceOutcome,
  type AttendancePage,
  type AttendanceQueueStatus,
  type AttendanceRecord,
  type DayCheck,
  type DayStatus,
  type ResolvedScope,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { readAttendanceLock } from "../attendance-queue/attendance-lock";
import { dayWhere, employeeWhere } from "../../common/scope/scope-filter";
import { RecalcQueueService, type RecalcTarget } from "../attendance-queue/recalc-queue.service";
import { AttendanceEngineService, type DayRun } from "./attendance-engine.service";
import { AttendanceEventsService } from "../attendance-live/attendance-events.service";
import { SORTS, type ListAttendanceQueryDto, type OverviewQueryDto, type RecalculateRangeDto } from "./dto";

const fullName = sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`;

type AttendanceSort = (typeof SORTS)[number];

/** Absent, missing a check-out, late or left early: what a manager checks first. */
const NEEDS_ATTENTION = sql`(${daily_attendances.status} IN ('ABSENT', 'INCOMPLETE')
  OR ${daily_attendances.late_minutes} > 0 OR ${daily_attendances.early_leave_minutes} > 0)`;

/** ORDER BY for a whitelisted sort; ties fall back to date (newest) then name. */
function orderFor(sort: AttendanceSort) {
  const [field, dir] = sort.split(":") as [string, "asc" | "desc"];
  const by = dir === "asc" ? asc : desc;
  const column =
    field === "name"
      ? sql`lower(${fullName})`
      : field === "in"
        ? sql`${daily_attendances.first_in_at} ${dir === "asc" ? sql`ASC NULLS LAST` : sql`DESC NULLS LAST`}`
        : field === "worked"
          ? daily_attendances.worked_minutes
          : daily_attendances.work_date;
  const first = field === "in" ? column : by(column as Parameters<typeof asc>[0]);
  return [first, desc(daily_attendances.work_date), asc(employees.first_name)];
}

/** Employees whose full name or code contains `search` (ILIKE wildcards escaped); none when blank. */
function nameOrCode(search?: string) {
  const q = search?.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
  if (!q) return undefined;
  const like = `%${q}%`;
  return sql`(${fullName} ILIKE ${like} OR ${employees.employee_code} ILIKE ${like})`;
}

/** Reads saved attendance, explains a day, and starts recalculations. */
@Injectable()
export class AttendanceService {
  /** The company's attendance lock. */
  lock(organizationId: string): Promise<AttendanceLock> {
    return readAttendanceLock(this.db, organizationId);
  }

  /** Sets the lock day (company admin only, checked by the controller) and writes the audit log. */
  async setLock(organizationId: string, actorId: string, lockDay: number | null): Promise<AttendanceLock> {
    const problem = validateLockDay(lockDay);
    if (problem) throw new BadRequestException(problem);
    await this.db.transaction(async (tx) => {
      await tx.update(organizations).set({ attendance_lock_day: lockDay, updated_at: new Date() }).where(eq(organizations.id, organizationId));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actorId,
        action: "ATTENDANCE_LOCK_CHANGED",
        entity: "organizations",
        entity_id: organizationId,
        details: { lockDay },
      });
    });
    return this.lock(organizationId);
  }

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly engine: AttendanceEngineService,
    private readonly queue: RecalcQueueService,
    private readonly events: AttendanceEventsService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  private checkRange(from: string, to: string) {
    if (!isRealDate(from) || !isRealDate(to)) throw new BadRequestException("Enter valid dates.");
    if (to < from) throw new BadRequestException("The end date cannot be before the start date.");
    if (daysBetween(from, to) + 1 > MAX_ATTENDANCE_RANGE_DAYS) {
      throw new BadRequestException(`Choose at most ${MAX_ATTENDANCE_RANGE_DAYS} days.`);
    }
  }

  /**
   * The dashboard charts: for each day in the range, how many people were in each state; and for the
   * last day, how many were present of everyone with a row, per department. Limited to what the
   * person may see.
   */
  async overview(organizationId: string, scope: ResolvedScope | null, q: OverviewQueryDto) {
    this.checkRange(q.from, q.to);
    const base = and(
      eq(daily_attendances.organization_id, organizationId),
      sql`${daily_attendances.work_date} >= ${q.from}`,
      sql`${daily_attendances.work_date} <= ${q.to}`,
      scope ? dayWhere(scope) : undefined,
      q.branchId ? eq(daily_attendances.branch_id, q.branchId) : undefined
    );
    const present = sql`${daily_attendances.status} IN ('PRESENT', 'HALF_DAY', 'INCOMPLETE')`;
    const [days, byDepartment] = await Promise.all([
      this.db
        .select({
          date: sql<string>`${daily_attendances.work_date}::text`,
          present: sql<number>`(count(*) FILTER (WHERE ${present}))::int`,
          absent: sql<number>`(count(*) FILTER (WHERE ${daily_attendances.status} = 'ABSENT'))::int`,
          notIn: sql<number>`(count(*) FILTER (WHERE ${daily_attendances.status} = 'NOT_IN'))::int`,
          leave: sql<number>`(count(*) FILTER (WHERE ${daily_attendances.status} = 'LEAVE'))::int`,
          late: sql<number>`(count(*) FILTER (WHERE ${daily_attendances.late_minutes} > 0))::int`,
          overtimeMinutes: sql<number>`coalesce(sum(${daily_attendances.overtime_minutes}), 0)::int`,
        })
        .from(daily_attendances)
        .innerJoin(employees, eq(daily_attendances.employee_id, employees.id))
        .where(base)
        .groupBy(daily_attendances.work_date)
        .orderBy(asc(daily_attendances.work_date)),
      this.db
        .select({
          name: sql<string>`coalesce(${departments.name}, 'No department')`,
          present: sql<number>`(count(*) FILTER (WHERE ${present}))::int`,
          total: sql<number>`(count(*) FILTER (WHERE ${daily_attendances.status} IN ('PRESENT', 'HALF_DAY', 'INCOMPLETE', 'ABSENT', 'NOT_IN')))::int`,
        })
        .from(daily_attendances)
        .innerJoin(employees, eq(daily_attendances.employee_id, employees.id))
        .leftJoin(departments, eq(daily_attendances.department_id, departments.id))
        .where(and(base, sql`${daily_attendances.work_date} = ${q.to}`))
        .groupBy(departments.name)
        .orderBy(desc(sql`count(*)`)),
    ]);
    return { days, departments: byDepartment.filter((d) => d.total > 0) };
  }

  /**
   * Saved days, newest first. `scope` null means "my own days" (already limited by employee).
   * Like `q.status`, `only` narrows the rows and `total` but not the summary.
   */
  async list(
    organizationId: string,
    scope: ResolvedScope | null,
    q: ListAttendanceQueryDto,
    only: { statuses?: DayStatus[]; cameIn?: boolean } = {}
  ): Promise<AttendancePage> {
    this.checkRange(q.from, q.to);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const base = and(
      eq(daily_attendances.organization_id, organizationId),
      sql`${daily_attendances.work_date} >= ${q.from}`,
      sql`${daily_attendances.work_date} <= ${q.to}`,
      scope ? dayWhere(scope) : undefined,
      q.employeeId ? eq(daily_attendances.employee_id, q.employeeId) : undefined,
      q.branchId ? eq(daily_attendances.branch_id, q.branchId) : undefined,
      q.departmentId ? eq(daily_attendances.department_id, q.departmentId) : undefined,
      nameOrCode(q.search),
      q.attention === "true" ? NEEDS_ATTENTION : undefined,
      q.late === "true" ? sql`${daily_attendances.late_minutes} > 0` : undefined
    );
    const narrow = and(
      q.status ? eq(daily_attendances.status, q.status) : undefined,
      only.statuses?.length ? inArray(daily_attendances.status, only.statuses) : undefined,
      only.cameIn === undefined
        ? undefined
        : only.cameIn
          ? sql`${daily_attendances.first_in_at} IS NOT NULL`
          : sql`${daily_attendances.first_in_at} IS NULL`
    );
    const where = and(base, narrow);

    const [rows, counts] = await Promise.all([
      this.records(where, pageSize, (page - 1) * pageSize, q.sort),
      this.db
        .select({
          status: daily_attendances.status,
          n: sql<number>`count(*)::int`,
          matching: narrow ? sql<number>`(count(*) FILTER (WHERE ${narrow}))::int` : sql<number>`count(*)::int`,
          late: sql<number>`(count(*) FILTER (WHERE ${daily_attendances.late_minutes} > 0))::int`,
          worked: sql<number>`coalesce(sum(${daily_attendances.worked_minutes}), 0)::int`,
        })
        .from(daily_attendances)
        .innerJoin(employees, eq(daily_attendances.employee_id, employees.id))
        .where(base)
        .groupBy(daily_attendances.status),
    ]);
    const summary: AttendancePage["summary"] = {};
    const totals = { lateDays: 0, workedMinutes: 0 };
    for (const c of counts) {
      summary[c.status] = c.n;
      totals.lateDays += c.late;
      totals.workedMinutes += c.worked;
    }
    const total = counts.reduce((sum, c) => sum + c.matching, 0);
    return { items: rows, total, page, pageSize, summary, totals };
  }

  private async records(
    where: ReturnType<typeof and>,
    limit: number,
    offset: number,
    sort: AttendanceSort = "date:desc"
  ): Promise<AttendanceRecord[]> {
    const rows = await this.db
      .select({
        id: daily_attendances.id,
        employeeId: daily_attendances.employee_id,
        employeeName: fullName,
        employeeCode: employees.employee_code,
        workDate: daily_attendances.work_date,
        branchId: daily_attendances.branch_id,
        branchName: branches.name,
        timeZone: sql<string>`coalesce(${branches.timezone}, 'UTC')`,
        departmentName: departments.name,
        shiftName: shifts.name,
        status: daily_attendances.status,
        dayType: daily_attendances.day_type,
        provisional: daily_attendances.provisional,
        shiftOver: daily_attendances.shift_over,
        firstInAt: daily_attendances.first_in_at,
        lastOutAt: daily_attendances.last_out_at,
        workedMinutes: daily_attendances.worked_minutes,
        breakMinutes: daily_attendances.break_minutes,
        lateMinutes: daily_attendances.late_minutes,
        earlyLeaveMinutes: daily_attendances.early_leave_minutes,
        overtimeMinutes: daily_attendances.overtime_minutes,
        calculatedAt: daily_attendances.calculated_at,
      })
      .from(daily_attendances)
      .innerJoin(employees, eq(daily_attendances.employee_id, employees.id))
      .leftJoin(branches, eq(daily_attendances.branch_id, branches.id))
      .leftJoin(departments, eq(daily_attendances.department_id, departments.id))
      .leftJoin(shifts, eq(daily_attendances.shift_id, shifts.id))
      .where(where)
      .orderBy(...orderFor(sort), asc(daily_attendances.id))
      .limit(limit)
      .offset(offset);
    return rows.map((r) => ({
      ...r,
      dayType: r.dayType as AttendanceRecord["dayType"],
      firstInAt: r.firstInAt?.toISOString() ?? null,
      lastOutAt: r.lastOutAt?.toISOString() ?? null,
      calculatedAt: r.calculatedAt.toISOString(),
    }));
  }

  /** People in reach for the employee picker (search by name or code, at most 20). */
  async employeeOptions(
    organizationId: string,
    scope: ResolvedScope,
    search?: string
  ): Promise<{ value: string; label: string; description: string }[]> {
    return this.db
      .select({
        value: employees.id,
        label: fullName,
        description: sql<string>`concat_ws(', ', ${employees.employee_code}, ${departments.name})`,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.department_id, departments.id))
      .where(and(eq(employees.organization_id, organizationId), employeeWhere(scope), nameOrCode(search)))
      .orderBy(asc(employees.first_name), asc(employees.employee_code))
      .limit(20);
  }

  /** The employee, if the person may see them; 404 otherwise (never reveal other people). */
  private async employeeInScope(organizationId: string, scope: ResolvedScope | null, employeeId: string) {
    const [emp] = await this.db
      .select({ id: employees.id, name: fullName, code: employees.employee_code })
      .from(employees)
      .where(and(eq(employees.organization_id, organizationId), eq(employees.id, employeeId), scope ? employeeWhere(scope) : undefined));
    if (!emp) throw new NotFoundException("Employee not found.");
    return emp;
  }

  /**
   * The employee, if the person may see this one day: the employee is in their data access
   * now, or the saved day was worked in a branch or department they look after (so an
   * employee who moved away can still be checked for the days in the list). 404 otherwise.
   */
  private async dayInScope(organizationId: string, scope: ResolvedScope | null, employeeId: string, date: string) {
    if (!scope) return this.employeeInScope(organizationId, null, employeeId);
    const now = employeeWhere(scope);
    const then = dayWhere(scope);
    const [emp] = await this.db
      .select({ id: employees.id, name: fullName, code: employees.employee_code })
      .from(employees)
      .leftJoin(
        daily_attendances,
        and(eq(daily_attendances.employee_id, employees.id), eq(daily_attendances.work_date, date))
      )
      .where(
        and(
          eq(employees.organization_id, organizationId),
          eq(employees.id, employeeId),
          now && then ? sql`(${now} OR (${daily_attendances.id} IS NOT NULL AND ${then}))` : undefined
        )
      )
      .limit(1);
    if (!emp) throw new NotFoundException("Employee not found.");
    return emp;
  }

  /** How a day was worked out: the saved row, a fresh calculation and every step. */
  async dayCheck(organizationId: string, scope: ResolvedScope | null, employeeId: string, date: string): Promise<DayCheck> {
    if (!isRealDate(date)) throw new BadRequestException("Enter a valid date.");
    const emp = await this.dayInScope(organizationId, scope, employeeId, date);
    const snap = await this.engine.snapshotFor(organizationId, employeeId, date);
    const run = await this.engine.preview(snap, employeeId, date);
    if (!run) throw new NotFoundException("Employee not found.");
    return this.describe(organizationId, emp, date, run);
  }

  /**
   * Work the day out now, save it, and explain it. A queued or failing entry for the
   * day that was there before we started is cleared (this run covered it); one queued
   * after we started stays, so newer changes are still picked up.
   */
  async recalculateDay(
    organizationId: string,
    scope: ResolvedScope,
    actorId: string,
    employeeId: string,
    date: string
  ): Promise<DayCheck> {
    if (!isRealDate(date)) throw new BadRequestException("Enter a valid date.");
    const emp = await this.dayInScope(organizationId, scope, employeeId, date);
    const startedAt = new Date();
    const snap = await this.engine.snapshotFor(organizationId, employeeId, date);
    const locked = lockProblem([date], snap.lockedBefore);
    if (locked) throw new BadRequestException(locked);
    const run = await this.engine.recalculate(snap, employeeId, date);
    if (!run) throw new NotFoundException("Employee not found.");
    const cleared = await this.db
      .delete(attendance_recalc_queue)
      .where(
        and(
          eq(attendance_recalc_queue.organization_id, organizationId),
          eq(attendance_recalc_queue.employee_id, employeeId),
          eq(attendance_recalc_queue.work_date, date),
          sql`${attendance_recalc_queue.queued_at} <= ${startedAt.toISOString()}::timestamptz`
        )
      )
      .returning({ id: attendance_recalc_queue.id });
    if (cleared.length) this.events.queueChanged(organizationId);
    await this.audit(organizationId, actorId, "ATTENDANCE_DAY_RECALCULATED", employeeId, { date });
    return this.describe(organizationId, emp, date, run);
  }

  private async audit(organizationId: string, actorId: string, action: string, entityId: string | null, details: Record<string, unknown>) {
    await this.db.insert(audit_logs).values({
      organization_id: organizationId,
      user_id: actorId,
      action,
      entity: "daily_attendances",
      entity_id: entityId,
      details,
    });
  }

  private async describe(
    organizationId: string,
    emp: { id: string; name: string; code: string },
    date: string,
    run: DayRun
  ): Promise<DayCheck> {
    const [stored] = await this.records(
      and(
        eq(daily_attendances.organization_id, organizationId),
        eq(daily_attendances.employee_id, emp.id),
        eq(daily_attendances.work_date, date)
      ),
      1,
      0
    );
    const [queuedRow] = await this.db
      .select({ id: attendance_recalc_queue.id })
      .from(attendance_recalc_queue)
      .where(and(eq(attendance_recalc_queue.employee_id, emp.id), eq(attendance_recalc_queue.work_date, date)));

    const { input } = run.inputs;
    const fresh = toView(run.outcome);
    const day = input.shifts.day;
    return {
      employee: emp,
      workDate: date,
      timeZone: input.timeZone,
      stored: stored ?? null,
      fresh,
      upToDate: sameResult(stored ?? null, fresh),
      queued: !!queuedRow,
      shift: day
        ? { name: day.shiftName, ...day.timeTable, fromRoster: run.inputs.fromRoster }
        : null,
      ruleSetName: input.ruleSetName,
      trace: run.outcome.trace,
      punches: run.outcome.punches.map((p) => ({
        ...p,
        localTime: localTimeOf(new Date(p.at), input.timeZone),
        localDate: localDateOf(new Date(p.at), input.timeZone),
      })),
    };
  }

  /**
   * Queue a range for recalculation (the admin repair tool). With `dryRun` it only counts
   * the days, so the page can ask for confirmation before a large job.
   */
  async recalculateRange(
    organizationId: string,
    scope: ResolvedScope,
    actorId: string,
    dto: RecalculateRangeDto
  ): Promise<{ queued: number; dryRun: boolean }> {
    this.checkRange(dto.from, dto.to);
    const target = await this.targetFor(organizationId, scope, dto);
    if (dto.dryRun) {
      return { queued: await this.queue.countRange(this.db, organizationId, target, dto.from, dto.to), dryRun: true };
    }
    const queued = await this.db.transaction(async (tx) => {
      const n = await this.queue.queueRange(tx, organizationId, target, dto.from, dto.to);
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actorId,
        action: "ATTENDANCE_RANGE_RECALCULATED",
        entity: "daily_attendances",
        details: {
          from: dto.from,
          to: dto.to,
          employeeId: dto.employeeId ?? null,
          branchId: dto.branchId ?? null,
          departmentId: dto.departmentId ?? null,
          queued: n,
        },
      });
      return n;
    });
    if (queued > 0) this.events.queueChanged(organizationId);
    return { queued, dryRun: false };
  }

  /** The recalculation target, limited to the person's data access. */
  private async targetFor(organizationId: string, scope: ResolvedScope, dto: RecalculateRangeDto): Promise<RecalcTarget> {
    if (dto.employeeId) {
      await this.employeeInScope(organizationId, scope, dto.employeeId);
      return { employeeIds: [dto.employeeId] };
    }
    const f = scope.employees;
    const inBranches = (branchId: string) => scope.branchIds === null || scope.branchIds.includes(branchId);

    if (dto.departmentId) {
      const [dept] = await this.db
        .select({ branchId: departments.branch_id })
        .from(departments)
        .where(and(eq(departments.organization_id, organizationId), eq(departments.id, dto.departmentId)));
      if (!dept) throw new NotFoundException("Department not found.");
      // Same rule as the department filter: chosen departments, else departments in their branches.
      const visible = f.by === "DEPARTMENT" ? f.ids.includes(dto.departmentId) : inBranches(dept.branchId);
      if (!visible) throw new ForbiddenException("Your data access does not include this department.");
      // The whole department is in reach: queue it as is.
      if (f.by === "ALL" || f.by === "BRANCH" || f.by === "DEPARTMENT") return { departmentIds: [dto.departmentId] };
      // Group or self access: only their people inside that department.
      return this.peopleIn(organizationId, scope, eq(employees.department_id, dto.departmentId));
    }
    if (dto.branchId) {
      if (!inBranches(dto.branchId)) throw new ForbiddenException("Your data access does not include this branch.");
      if (f.by === "ALL" || f.by === "BRANCH") return { branchIds: [dto.branchId] };
      // Department, own-team, group or self access with a branch picked: their people in that branch.
      return this.peopleIn(organizationId, scope, eq(employees.branch_id, dto.branchId));
    }
    switch (f.by) {
      case "ALL":
        return { all: true };
      case "BRANCH":
        return { branchIds: f.ids };
      case "DEPARTMENT":
        return { departmentIds: f.ids };
      case "GROUP":
        return { groupIds: f.ids };
      case "SELF":
        return { employeeIds: f.id ? [f.id] : [] };
    }
  }

  /** People in the person's data access who also match `extra`, as a recalculation target. */
  private async peopleIn(organizationId: string, scope: ResolvedScope, extra: ReturnType<typeof eq>): Promise<RecalcTarget> {
    const rows = await this.db
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.organization_id, organizationId), employeeWhere(scope), extra));
    return { employeeIds: rows.map((r) => r.id) };
  }

  /** How much work is waiting, and the days that keep failing. */
  async queueStatus(organizationId: string, scope: ResolvedScope): Promise<AttendanceQueueStatus> {
    const inQueue = and(eq(attendance_recalc_queue.organization_id, organizationId), employeeWhere(scope));
    const [[{ pending, failedCount }], failed, [sweep]] = await Promise.all([
      this.db
        .select({
          pending: sql<number>`count(*)::int`,
          failedCount: sql<number>`(count(*) FILTER (WHERE ${attendance_recalc_queue.last_error} IS NOT NULL))::int`,
        })
        .from(attendance_recalc_queue)
        .innerJoin(employees, eq(attendance_recalc_queue.employee_id, employees.id))
        .where(inQueue),
      this.db
        .select({
          employeeId: attendance_recalc_queue.employee_id,
          employeeName: fullName,
          workDate: attendance_recalc_queue.work_date,
          attempts: attendance_recalc_queue.attempts,
          lastError: sql<string>`${attendance_recalc_queue.last_error}`,
        })
        .from(attendance_recalc_queue)
        .innerJoin(employees, eq(attendance_recalc_queue.employee_id, employees.id))
        .where(and(inQueue, sql`${attendance_recalc_queue.last_error} IS NOT NULL`))
        .orderBy(desc(attendance_recalc_queue.attempts))
        .limit(20),
      this.db
        .select({ through: attendance_sweeps.swept_through })
        .from(attendance_sweeps)
        .where(eq(attendance_sweeps.organization_id, organizationId)),
    ]);
    return { pending, failedCount, failed, sweptThrough: sweep?.through ?? null };
  }
}

function toView(outcome: AttendanceOutcome): DayCheck["fresh"] {
  if (outcome.kind === "SKIP") return { kind: "SKIP", reason: outcome.reason };
  const r = outcome.result;
  return {
    kind: "ROW",
    result: { ...r, firstInAt: r.firstInAt?.toISOString() ?? null, lastOutAt: r.lastOutAt?.toISOString() ?? null },
  };
}

