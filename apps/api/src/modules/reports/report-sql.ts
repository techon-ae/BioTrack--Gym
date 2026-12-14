import {
  branches,
  devices,
  employees,
  punches,
  and,
  eq,
  sql,
} from "@biometric/db";
import type { ResolvedScope } from "@biometric/shared";
import { employeeWhere } from "../../common/scope/scope-filter";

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
    employeeWhere(ctx.scope),
    ctx.filters.branchId ? sql`COALESCE(${E.branch_id}, ${devices.branch_id}) = ${ctx.filters.branchId}` : undefined,
    ctx.filters.departmentId ? eq(E.department_id, ctx.filters.departmentId) : undefined,
    ...peopleConditions(ctx)
  )!;
}
