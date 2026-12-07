import {
  daily_attendances,
  departments,
  employee_groups,
  employee_group_members,
  employees,
  branches,
  leave_policies,
  requests,
  rule_sets,
  eq,
  and,
  sql,
} from "@biometric/db";
import { ALWAYS_UNPAID_LEAVE_TYPE, LATENESS_DEDUCTED_STATUS } from "@biometric/shared";
import { employeeWhere } from "../../../common/scope/scope-filter";
import {
  BY_PERSON,
  DAY_FROM,
  PERSON_COLUMNS,
  PERSON_FROM,
  SUMMARY_COLUMNS,
  dayConditions,
  peopleConditions,
  type ReportContext,
  type ReportQuery,
} from "../report-sql";

const D = daily_attendances;
const E = employees;

const WEEK = sql`date_trunc('week', ${D.work_date}::timestamp)::date`;
const MONTH = sql`to_char(${D.work_date}, 'YYYY-MM')`;
const PERSON_GROUP = sql`${E.id}, ${branches.id}, ${departments.id}`;

/** Totals per person for each week (Monday first). */
function perPersonByPeriod(
  ctx: ReportContext,
  period: "week" | "month",
  columns: ReturnType<typeof sql>,
  having: ReturnType<typeof sql>,
  joins: ReturnType<typeof sql> = sql``
): ReportQuery {
  const key = period === "week" ? WEEK : MONTH;
  const label = period === "week" ? sql`${WEEK}::text AS "week"` : sql`${MONTH} AS "month"`;
  return {
    inner: sql`SELECT ${label}, ${PERSON_COLUMNS}, ${columns}, ${E.id}::text AS "_id"
      ${PERSON_FROM}
      ${joins}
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

const RS = rule_sets;
/** The rule set the day was worked out with: its overtime levels and weekly limits. */
const DAY_RULES = sql`LEFT JOIN ${RS} ON ${RS.id} = ${D.rule_set_id}`;
/** The overtime kind of the day, as the key of `rule_sets.ot_levels`. */
const OT_KIND = sql`(CASE ${D.day_type} WHEN 'WORKING' THEN 'workday' WHEN 'WEEKEND' THEN 'weekend' ELSE 'holiday' END)`;
const rate = (level: number) => sql`coalesce((${RS.ot_levels} -> ${OT_KIND} -> 'rates' ->> ${level})::numeric, 1)`;
/** Overtime as paid minutes: each level times its pay rate (the shared `paidMinutes`). */
const PAID_OVERTIME = sql`coalesce(round(sum(${D.ot_level1_minutes} * ${rate(0)} + ${D.ot_level2_minutes} * ${rate(1)} + ${D.ot_level3_minutes} * ${rate(2)})), 0)::int`;

/**
 * True when the week may have weekly overtime, so the row is listed. The figures themselves are
 * worked out by `fillWeeklyOvertime` with the shared `weekOvertime`.
 */
const MAY_HAVE_WEEKLY = sql`coalesce(bool_or(${RS.weekly_ot_enabled} AND ${RS.weekly_ot_min_minutes} IS NOT NULL)
  AND sum(${D.worked_minutes}) > min(${RS.weekly_ot_min_minutes}), false)`;
const anyWork = sql`sum(${D.worked_minutes}) > 0`;
const anyOvertime = sql`sum(${D.overtime_minutes}) > 0`;

export const weeklyWorkedHours = (ctx: ReportContext) => perPersonByPeriod(ctx, "week", workedColumns, anyWork);
export const weeklyOvertime = (ctx: ReportContext) =>
  perPersonByPeriod(
    ctx,
    "week",
    sql`${overtimeColumns}, coalesce(sum(${D.worked_minutes}), 0)::int AS "worked",
      0 AS "weeklyOvertime", 0 AS "weeklyExtra", 0 AS "weeklyPaid"`,
    sql`sum(${D.overtime_minutes}) > 0 OR ${MAY_HAVE_WEEKLY}`,
    DAY_RULES
  );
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

const LP = leave_policies;
/** The leave request behind a LEAVE day and the company's setting for its type (one row at most). */
const DAY_LEAVE = sql`LEFT JOIN ${requests} ON ${requests.id} = ${D.leave_request_id}
  LEFT JOIN ${LP} ON ${LP.organization_id} = ${D.organization_id} AND ${LP.leave_type} = ${requests.leave_type}`;
/** The shared `isPaidLeave`, negated. A leave with no type is paid. */
const UNPAID_LEAVE_DAYS = sql`(count(*) FILTER (WHERE ${D.status} = 'LEAVE'
  AND (${requests.leave_type} = ${ALWAYS_UNPAID_LEAVE_TYPE} OR ${LP.is_paid} IS FALSE)))`;

/** Blank rather than a part total when some day was worked out before required time was saved. */
const REQUIRED_TIME = sql`(CASE WHEN bool_or(${D.scheduled_minutes} IS NULL) THEN NULL ELSE sum(${D.scheduled_minutes}) END)`;
const deductible = (minutes: typeof D.late_minutes | typeof D.early_leave_minutes) =>
  sql`coalesce(sum(${minutes}) FILTER (WHERE ${D.status} = ${LATENESS_DEDUCTED_STATUS}), 0)`;

/**
 * Payroll attendance: one month per person over finished days only (today is still running).
 * Payable days are worked out as `payableDays` in shared.
 */
export const summaryPayroll = (ctx: ReportContext): ReportQuery => {
  const n = (status: string) => sql`(count(*) FILTER (WHERE ${D.status} = ${status}))`;
  return {
    inner: sql`SELECT ${PERSON_COLUMNS},
        ${n("PRESENT")}::int AS "present",
        ${n("HALF_DAY")}::int AS "halfDays",
        ${n("LEAVE")}::int AS "leave",
        ${UNPAID_LEAVE_DAYS}::int AS "unpaidLeave",
        ${n("HOLIDAY")}::int AS "holidays",
        ${n("WEEKEND")}::int AS "weekends",
        ${n("ABSENT")}::int AS "absent",
        ${n("INCOMPLETE")}::int AS "incomplete",
        (${n("PRESENT")} + ${n("HALF_DAY")} * 0.5 + ${n("LEAVE")} - ${UNPAID_LEAVE_DAYS}
          + ${n("HOLIDAY")} + ${n("WEEKEND")})::float8 AS "payable",
        ${REQUIRED_TIME}::int AS "scheduled",
        coalesce(sum(${D.late_minutes}), 0)::int AS "lateMinutes",
        coalesce(sum(${D.early_leave_minutes}), 0)::int AS "earlyMinutes",
        ${deductible(D.late_minutes)}::int AS "lateDeduct",
        ${deductible(D.early_leave_minutes)}::int AS "earlyDeduct",
        coalesce(sum(${D.worked_minutes}), 0)::int AS "worked",
        coalesce(sum(${D.overtime_minutes}), 0)::int AS "overtime",
        coalesce(sum(${D.ot_level1_minutes}), 0)::int AS "otLevel1",
        coalesce(sum(${D.ot_level2_minutes}), 0)::int AS "otLevel2",
        coalesce(sum(${D.ot_level3_minutes}), 0)::int AS "otLevel3",
        0 AS "weeklyExtra",
        ${PAID_OVERTIME} AS "overtimePaid",
        ${E.id}::text AS "_id"
      ${PERSON_FROM}
      ${DAY_RULES}
      ${DAY_LEAVE}
      WHERE ${dayConditions(ctx)} AND NOT ${D.provisional}
      GROUP BY ${PERSON_GROUP}`,
    order: BY_PERSON,
  };
};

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
 * Leave per active person: days taken (saved LEAVE days in the dates). Days waiting (pending leave,
 * working days only) need each person's rule set, so `ReportsService` fills them in from `_id`/`_dept`.
 * Everyone in reach is listed, including those with none.
 */
export const summaryLeaveBalance = (ctx: ReportContext): ReportQuery => ({
  inner: sql`SELECT ${PERSON_COLUMNS},
      (SELECT count(*)::int FROM ${D}
        WHERE ${D.employee_id} = ${E.id} AND ${D.status} = 'LEAVE'
          AND ${D.work_date} >= ${ctx.from} AND ${D.work_date} <= ${ctx.to}) AS "taken",
      0 AS "waiting",
      ${E.id}::text AS "_id", ${E.department_id}::text AS "_dept"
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
