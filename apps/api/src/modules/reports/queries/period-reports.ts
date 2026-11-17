import { daily_attendances, departments, employee_groups, employee_group_members, employees, requests, branches, eq, and, sql } from "@biometric/db";
import { employeeWhere } from "../../../common/scope/scope-filter";
import {
  BY_PERSON,
  DAY_FROM,
  PERSON_COLUMNS,
  PERSON_FROM,
  SUMMARY_COLUMNS,
  dayConditions,
  peopleConditions,
  tz,
  type ReportContext,
  type ReportQuery,
} from "../report-sql";

const D = daily_attendances;
const E = employees;

const WEEK = sql`date_trunc('week', ${D.work_date}::timestamp)::date`;
const MONTH = sql`to_char(${D.work_date}, 'YYYY-MM')`;
const PERSON_GROUP = sql`${E.id}, ${branches.id}, ${departments.id}`;

/** Totals per person for each week (Monday first). */
function perPersonByPeriod(ctx: ReportContext, period: "week" | "month", columns: ReturnType<typeof sql>, having: ReturnType<typeof sql>): ReportQuery {
  const key = period === "week" ? WEEK : MONTH;
  const label = period === "week" ? sql`${WEEK}::text AS "week"` : sql`${MONTH} AS "month"`;
  return {
    inner: sql`SELECT ${label}, ${PERSON_COLUMNS}, ${columns}
      ${PERSON_FROM}
      WHERE ${dayConditions(ctx)}
      GROUP BY ${key}, ${PERSON_GROUP}
      HAVING ${having}`,
    order: sql.raw(`r."${period}" DESC, r."employee", r."code"`),
  };
}

const workedColumns = sql`(count(*) FILTER (WHERE ${D.worked_minutes} > 0))::int AS "days",
  coalesce(sum(${D.worked_minutes}), 0)::int AS "worked", coalesce(sum(${D.break_minutes}), 0)::int AS "breaks"`;
const overtimeColumns = sql`(count(*) FILTER (WHERE ${D.overtime_minutes} > 0))::int AS "days",
  coalesce(sum(${D.overtime_minutes}), 0)::int AS "overtime"`;
const anyWork = sql`sum(${D.worked_minutes}) > 0`;
const anyOvertime = sql`sum(${D.overtime_minutes}) > 0`;

export const weeklyWorkedHours = (ctx: ReportContext) => perPersonByPeriod(ctx, "week", workedColumns, anyWork);
export const weeklyOvertime = (ctx: ReportContext) => perPersonByPeriod(ctx, "week", overtimeColumns, anyOvertime);
export const monthlyWorkedHours = (ctx: ReportContext) => perPersonByPeriod(ctx, "month", workedColumns, anyWork);
export const monthlyOvertime = (ctx: ReportContext) => perPersonByPeriod(ctx, "month", overtimeColumns, anyOvertime);

/** Absent days per person with the day numbers: "3, 12, 19". */
export const monthlyAbsences = (ctx: ReportContext) =>
  perPersonByPeriod(
    ctx,
    "month",
    sql`(count(*) FILTER (WHERE ${D.status} = 'ABSENT' AND NOT ${D.provisional}))::int AS "absent",
      string_agg(extract(day FROM ${D.work_date})::int::text, ', ' ORDER BY ${D.work_date}) FILTER (WHERE ${D.status} = 'ABSENT' AND NOT ${D.provisional}) AS "dates"`,
    sql`count(*) FILTER (WHERE ${D.status} = 'ABSENT' AND NOT ${D.provisional}) > 0`
  );

export const summaryEmployee = (ctx: ReportContext): ReportQuery => ({
  inner: sql`SELECT ${PERSON_COLUMNS}, ${SUMMARY_COLUMNS}
    ${PERSON_FROM}
    WHERE ${dayConditions(ctx)}
    GROUP BY ${PERSON_GROUP}`,
  order: BY_PERSON,
});

/** Per department the day was worked in (the same department the day filter uses). */
export const summaryDepartment = (ctx: ReportContext): ReportQuery => ({
  inner: sql`SELECT ${branches.name} AS "branch", ${departments.name} AS "department",
      count(DISTINCT ${D.employee_id})::int AS "people", ${SUMMARY_COLUMNS}
    ${DAY_FROM}
    WHERE ${dayConditions(ctx)}
    GROUP BY ${branches.id}, ${departments.id}`,
  order: sql.raw(`r."branch", r."department"`),
});

/** Per employee group, counting the people in it now. A person in two groups is counted in both. */
export const summaryGroup = (ctx: ReportContext): ReportQuery => ({
  inner: sql`SELECT ${employee_groups.name} AS "group",
      count(DISTINCT ${D.employee_id})::int AS "people", ${SUMMARY_COLUMNS}
    FROM ${D}
    JOIN ${E} ON ${E.id} = ${D.employee_id}
    JOIN ${employee_group_members} ON ${employee_group_members.employee_id} = ${E.id}
      AND ${employee_group_members.organization_id} = ${ctx.organizationId}
    JOIN ${employee_groups} ON ${employee_groups.id} = ${employee_group_members.employee_group_id}
    WHERE ${dayConditions(ctx, false)}
      ${ctx.filters.groupId ? sql`AND ${employee_groups.id} = ${ctx.filters.groupId}` : sql``}
    GROUP BY ${employee_groups.id}`,
  order: sql.raw(`r."group"`),
});

/**
 * Leave per active person: days taken (saved LEAVE days in the dates) and days waiting (pending
 * leave requests, cut to the dates). Everyone in reach is listed, including those with none.
 */
export const summaryLeaveBalance = (ctx: ReportContext): ReportQuery => ({
  inner: sql`SELECT ${PERSON_COLUMNS},
      (SELECT count(*)::int FROM ${D}
        WHERE ${D.employee_id} = ${E.id} AND ${D.status} = 'LEAVE'
          AND ${D.work_date} >= ${ctx.from} AND ${D.work_date} <= ${ctx.to}) AS "taken",
      (SELECT coalesce(sum(greatest(0,
          least((${requests.end_at} AT TIME ZONE ${tz})::date, ${ctx.to}::date + 1)
          - greatest((${requests.start_at} AT TIME ZONE ${tz})::date, ${ctx.from}::date))), 0)::int
        FROM ${requests}
        WHERE ${requests.employee_id} = ${E.id} AND ${requests.type} = 'LEAVE' AND ${requests.status} = 'PENDING') AS "waiting"
    FROM ${E}
    JOIN ${branches} ON ${branches.id} = ${E.branch_id}
    JOIN ${departments} ON ${departments.id} = ${E.department_id}
    WHERE ${and(
      eq(E.organization_id, ctx.organizationId),
      eq(E.status, "ACTIVE"),
      employeeWhere(ctx.scope),
      ctx.filters.branchId ? eq(E.branch_id, ctx.filters.branchId) : undefined,
      ctx.filters.departmentId ? eq(E.department_id, ctx.filters.departmentId) : undefined,
      ...peopleConditions(ctx)
    )}`,
  order: BY_PERSON,
});
