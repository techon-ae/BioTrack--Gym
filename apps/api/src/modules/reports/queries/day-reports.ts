import { daily_attendances, requests, shifts, sql } from "@biometric/db";
import { DAY_FROM, NEWEST_FIRST, REPORT_STATUS, dayColumns, dayConditions, hhmm, tz, type ReportContext, type ReportQuery, type Sql } from "../report-sql";

const D = daily_attendances;

/** A report with one line per saved day: the same joins and filters, a different extra column set and condition. */
function dayReport(ctx: ReportContext, columns?: Sql, only?: Sql, joins?: Sql): ReportQuery {
  return {
    inner: sql`SELECT ${dayColumns()}${columns ? sql`, ${columns}` : sql``}
      ${DAY_FROM} ${joins ?? sql``}
      WHERE ${dayConditions(ctx)} ${only ? sql`AND ${only}` : sql``}`,
    order: NEWEST_FIRST,
  };
}

const firstIn = sql`${hhmm(D.first_in_at)} AS "firstIn"`;
const lastOut = sql`${hhmm(D.last_out_at)} AS "lastOut"`;

export const dailyTimeCard = (ctx: ReportContext) =>
  dayReport(
    ctx,
    sql`${REPORT_STATUS} AS "status", ${firstIn}, ${lastOut},
      ${D.worked_minutes} AS "worked", ${D.break_minutes} AS "breaks", ${D.late_minutes} AS "late",
      ${D.early_leave_minutes} AS "early", ${D.overtime_minutes} AS "overtime"`
  );

/** One person, oldest day first (a history reads downwards). The person is chosen in `ctx.filters.employeeId`. */
export const employeeHistory = (ctx: ReportContext): ReportQuery => ({
  inner: sql`SELECT ${D.work_date}::text AS "date", ${REPORT_STATUS} AS "status", ${shifts.name} AS "shift",
      ${firstIn}, ${lastOut}, ${D.worked_minutes} AS "worked", ${D.break_minutes} AS "breaks",
      ${D.late_minutes} AS "late", ${D.early_leave_minutes} AS "early", ${D.overtime_minutes} AS "overtime"
    ${DAY_FROM}
    LEFT JOIN ${shifts} ON ${shifts.id} = ${D.shift_id}
    WHERE ${dayConditions(ctx)}`,
  order: sql.raw(`r."date" ASC`),
});

export const dailyWorkedHours =(ctx: ReportContext) =>
  dayReport(ctx, sql`${firstIn}, ${lastOut}, ${D.worked_minutes} AS "worked", ${D.break_minutes} AS "breaks"`, sql`${D.worked_minutes} > 0`);

export const dailyOvertime = (ctx: ReportContext) =>
  dayReport(
    ctx,
    sql`${D.worked_minutes} AS "worked", ${D.overtime_minutes} AS "overtime", ${D.ot_level1_minutes} AS "otLevel1",
      ${D.ot_level2_minutes} AS "otLevel2", ${D.ot_level3_minutes} AS "otLevel3"`,
    sql`${D.overtime_minutes} > 0`
  );

/** The leave request's own dates: it is stored as midnight to the midnight after the last day. */
export const dailyLeave = (ctx: ReportContext) =>
  dayReport(
    ctx,
    sql`((${requests.start_at} AT TIME ZONE ${tz})::date)::text AS "leaveFrom",
      ((((${requests.end_at} AT TIME ZONE ${tz})::date) - 1))::text AS "leaveTo",
      ${requests.reason} AS "reason"`,
    sql`${D.status} = 'LEAVE'`,
    sql`LEFT JOIN ${requests} ON ${requests.id} = ${D.leave_request_id}`
  );

export const dailyLateIn = (ctx: ReportContext) =>
  dayReport(ctx, sql`${firstIn}, ${D.late_minutes} AS "late"`, sql`${D.late_minutes} > 0`);

export const dailyEarlyOut = (ctx: ReportContext) =>
  dayReport(ctx, sql`${lastOut}, ${D.early_leave_minutes} AS "early"`, sql`${D.early_leave_minutes} > 0`);

/**
 * Finished days with a check-in and no counted check-out, whatever the rule set made of them
 * (incomplete, absent or half day). `employeeId` is not a column: the page uses it to open the day.
 */
export const missingPunch = (ctx: ReportContext) =>
  dayReport(
    ctx,
    sql`${firstIn}, ${REPORT_STATUS} AS "status", ${D.employee_id}::text AS "employeeId"`,
    sql`NOT ${D.provisional} AND ${D.first_in_at} IS NOT NULL AND ${D.last_out_at} IS NULL`
  );

/**
 * Every day with something to look at, with what it was in words. Absent, half day and a missing
 * check-out count once the day is final; late and early out as soon as they are recorded.
 */
export const dailyExceptions = (ctx: ReportContext) => {
  const problem = sql`concat_ws(', ',
    CASE WHEN ${D.status} = 'ABSENT' AND NOT ${D.provisional} THEN 'Absent' END,
    CASE WHEN ${D.status} = 'HALF_DAY' AND NOT ${D.provisional} THEN 'Half day' END,
    CASE WHEN NOT ${D.provisional} AND ${D.first_in_at} IS NOT NULL AND ${D.last_out_at} IS NULL THEN 'No check-out' END,
    CASE WHEN ${D.late_minutes} > 0 THEN 'Late in' END,
    CASE WHEN ${D.early_leave_minutes} > 0 THEN 'Early out' END)`;
  return dayReport(
    ctx,
    sql`${problem} AS "problem", ${firstIn}, ${lastOut}, ${D.late_minutes} AS "late",
      ${D.early_leave_minutes} AS "early", ${REPORT_STATUS} AS "status"`,
    sql`${problem} <> ''`
  );
};

/** Final absences, plus today's people with no punch yet ("Not in yet"), so the list is useful in the morning. */
export const dailyAbsent = (ctx: ReportContext) =>
  dayReport(ctx, sql`${REPORT_STATUS} AS "status"`, sql`${D.status} IN ('ABSENT', 'NOT_IN') AND NOT (${D.provisional} AND ${D.first_in_at} IS NOT NULL)`);
