import { daily_attendances, requests, sql } from "@biometric/db";
import { DAY_FROM, NEWEST_FIRST, dayColumns, dayConditions, hhmm, tz, type ReportContext, type ReportQuery, type Sql } from "../report-sql";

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
    sql`(CASE WHEN ${D.status} = 'ABSENT' AND ${D.provisional} THEN 'NOT_IN' ELSE ${D.status}::text END) AS "status", ${firstIn}, ${lastOut},
      ${D.worked_minutes} AS "worked", ${D.break_minutes} AS "breaks", ${D.late_minutes} AS "late",
      ${D.early_leave_minutes} AS "early", ${D.overtime_minutes} AS "overtime"`
  );

export const dailyWorkedHours = (ctx: ReportContext) =>
  dayReport(ctx, sql`${firstIn}, ${lastOut}, ${D.worked_minutes} AS "worked", ${D.break_minutes} AS "breaks"`, sql`${D.worked_minutes} > 0`);

export const dailyOvertime = (ctx: ReportContext) =>
  dayReport(ctx, sql`${D.worked_minutes} AS "worked", ${D.overtime_minutes} AS "overtime"`, sql`${D.overtime_minutes} > 0`);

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

export const dailyAbsent = (ctx: ReportContext) => dayReport(ctx, undefined, sql`${D.status} = 'ABSENT' AND NOT ${D.provisional}`);
