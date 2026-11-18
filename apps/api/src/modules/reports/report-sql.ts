import {
  branches,
  daily_attendances,
  departments,
  devices,
  employees,
  punches,
  requests,
  and,
  eq,
  sql,
} from "@biometric/db";
import type { ResolvedScope } from "@biometric/shared";
import { dayWhere, employeeWhere } from "../../common/scope/scope-filter";

export type Sql = ReturnType<typeof sql>;
type AnyColumn = Parameters<typeof eq>[0];

export interface ReportFilters {
  /** One person (the Employee history report). */
  employeeId?: string;
  branchId?: string;
  departmentId?: string;
  groupId?: string;
  search?: string;
}

export interface ReportContext {
  organizationId: string;
  scope: ResolvedScope;
  from: string;
  to: string;
  filters: ReportFilters;
}

/** A report's SELECT (rows keyed like its columns) and the ORDER BY over those output columns. */
export interface ReportQuery {
  inner: Sql;
  order: Sql;
}

const D = daily_attendances;
const E = employees;

export const fullName: Sql = sql`concat_ws(' ', ${E.first_name}, ${E.last_name})`;

/** The branch's time zone; UTC for a punch that has no branch at all. */
export const tz: Sql = sql`COALESCE(${branches.timezone}, 'UTC')`;

/** "09:05" in the branch's own time. */
export const hhmm = (column: Sql | AnyColumn): Sql => sql`to_char(${column} AT TIME ZONE ${tz}, 'HH24:MI')`;

/** Local calendar date of a punch time in the branch's own time zone. */
export const localDate = (column: Sql | AnyColumn): Sql => sql`((${column} AT TIME ZONE ${tz})::date)`;

/** Order the dates before the people. */
export const NEWEST_FIRST: Sql = sql.raw(`r."date" DESC, r."employee", r."code"`);
export const BY_PERSON: Sql = sql.raw(`r."employee", r."code"`);

/** Name or code contains the text (LIKE wildcards escaped). */
export function nameOrCode(search?: string): Sql | undefined {
  const q = search?.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
  if (!q) return undefined;
  const like = `%${q}%`;
  return sql`(${fullName} ILIKE ${like} OR ${E.employee_code} ILIKE ${like})`;
}

/** Only people in the employee group; the group id is checked against the company too. */
function inGroup(organizationId: string, groupId?: string): Sql | undefined {
  if (!groupId) return undefined;
  return sql`${E.id} IN (SELECT m.employee_id FROM employee_group_members m
    WHERE m.employee_group_id = ${groupId} AND m.organization_id = ${organizationId})`;
}

/** Name search and group: the same for every report that joins `employees`. */
export const peopleConditions = (ctx: ReportContext, withGroup = true): (Sql | undefined)[] => [
  nameOrCode(ctx.filters.search),
  withGroup ? inGroup(ctx.organizationId, ctx.filters.groupId) : undefined,
];

/**
 * Conditions for a report over saved days. A day belongs to the branch and department it
 * was worked in (as on the Daily Attendance page), so those are the columns filtered.
 */
export function dayConditions(ctx: ReportContext, withGroup = true): Sql {
  return and(
    eq(D.organization_id, ctx.organizationId),
    sql`${D.work_date} >= ${ctx.from}`,
    sql`${D.work_date} <= ${ctx.to}`,
    dayWhere(ctx.scope),
    ctx.filters.branchId ? eq(D.branch_id, ctx.filters.branchId) : undefined,
    ctx.filters.departmentId ? eq(D.department_id, ctx.filters.departmentId) : undefined,
    ctx.filters.employeeId ? eq(D.employee_id, ctx.filters.employeeId) : undefined,
    ...peopleConditions(ctx, withGroup)
  )!;
}

/**
 * Conditions for a report over punches. Punches belong to people through their current
 * branch and department. The dates are local dates in the branch's time zone; the plain
 * time bounds on top let the (company, time) index do the narrowing.
 */
export function punchConditions(ctx: ReportContext, opts: { matchedOnly: boolean; extraDays?: number }): Sql {
  const extra = opts.extraDays ?? 0;
  return and(
    eq(punches.organization_id, ctx.organizationId),
    sql`${punches.punched_at} >= (${ctx.from}::date - 1)::timestamptz`,
    sql`${punches.punched_at} < (${ctx.to}::date + ${2 + extra}::int)::timestamptz`,
    sql`${localDate(punches.punched_at)} BETWEEN ${ctx.from}::date AND (${ctx.to}::date + ${extra}::int)`,
    opts.matchedOnly ? sql`${punches.employee_id} IS NOT NULL` : undefined,
    // A manual punch counts only while its request is approved (a revoked one stays on file).
    opts.matchedOnly ? sql`(${punches.source} <> 'MANUAL' OR ${requests.status} = 'APPROVED')` : undefined,
    employeeWhere(ctx.scope),
    ctx.filters.branchId ? sql`COALESCE(${E.branch_id}, ${devices.branch_id}) = ${ctx.filters.branchId}` : undefined,
    ctx.filters.departmentId ? eq(E.department_id, ctx.filters.departmentId) : undefined,
    ...peopleConditions(ctx)
  )!;
}

/** The joins every day report starts from: the person, and the branch and department of the day. */
export const DAY_FROM: Sql = sql`FROM ${D}
  JOIN ${E} ON ${E.id} = ${D.employee_id}
  JOIN ${branches} ON ${branches.id} = ${D.branch_id}
  JOIN ${departments} ON ${departments.id} = ${D.department_id}`;

/** The same, but showing the person's current branch and department (for totals per person). */
export const PERSON_FROM: Sql = sql`FROM ${D}
  JOIN ${E} ON ${E.id} = ${D.employee_id}
  JOIN ${branches} ON ${branches.id} = ${E.branch_id}
  JOIN ${departments} ON ${departments.id} = ${E.department_id}`;

/** The columns that name the person and the date at the start of a day report. */
export const dayColumns = (date: Sql | AnyColumn = D.work_date): Sql =>
  sql`${date}::text AS "date", ${E.employee_code} AS "code", ${fullName} AS "employee",
  ${branches.name} AS "branch", ${departments.name} AS "department"`;

/** The columns that name the person at the start of a total per person. */
export const PERSON_COLUMNS: Sql = sql`${E.employee_code} AS "code", ${fullName} AS "employee",
  ${branches.name} AS "branch", ${departments.name} AS "department"`;

/** The status a report shows for a saved day (the SQL twin of `reportDayStatus` in shared). */
export const REPORT_STATUS: Sql = sql`(CASE
  WHEN ${D.provisional} AND ${D.status} = 'ABSENT' AND ${D.first_in_at} IS NOT NULL THEN 'AT_WORK'
  WHEN ${D.provisional} AND ${D.status} = 'ABSENT' THEN 'NOT_IN'
  WHEN ${D.provisional} AND ${D.status} = 'INCOMPLETE' THEN 'AT_WORK'
  ELSE ${D.status}::text END)`;

/** Counts and totals over saved days, used by every summary report. */
export const SUMMARY_COLUMNS: Sql = sql`
  (count(*) FILTER (WHERE ${D.status} = 'PRESENT'))::int AS "present",
  (count(*) FILTER (WHERE ${D.status} = 'HALF_DAY'))::int AS "halfDays",
  -- A day still running is not decided yet ("absent so far"), so it is not counted as absent.
  (count(*) FILTER (WHERE ${D.status} = 'ABSENT' AND NOT ${D.provisional}))::int AS "absent",
  (count(*) FILTER (WHERE ${D.status} = 'LEAVE'))::int AS "leave",
  -- Likewise an open check-in today is someone at work, not a missing check-out.
  (count(*) FILTER (WHERE ${D.status} = 'INCOMPLETE' AND NOT ${D.provisional}))::int AS "incomplete",
  (count(*) FILTER (WHERE ${D.late_minutes} > 0))::int AS "lateDays",
  coalesce(sum(${D.late_minutes}), 0)::int AS "lateMinutes",
  (count(*) FILTER (WHERE ${D.early_leave_minutes} > 0))::int AS "earlyDays",
  coalesce(sum(${D.early_leave_minutes}), 0)::int AS "earlyMinutes",
  coalesce(sum(${D.worked_minutes}), 0)::int AS "worked",
  coalesce(sum(${D.overtime_minutes}), 0)::int AS "overtime"`;
