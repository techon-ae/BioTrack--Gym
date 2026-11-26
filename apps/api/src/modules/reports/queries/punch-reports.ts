import { branches, departments, devices, employees, punches, requests, sql } from "@biometric/db";
import { DUPLICATE_PUNCH_SECONDS } from "@biometric/shared";
import {
  dayColumns,
  fullName,
  hhmm,
  localDate,
  punchConditions,
  tz,
  type ReportContext,
  type ReportQuery,
} from "../report-sql";

const P = punches;
const E = employees;

/** Punches joined to the person (when matched), their device and the request behind a manual one. */
const PUNCH_FROM = sql`FROM ${P}
  LEFT JOIN ${E} ON ${E.id} = ${P.employee_id}
  LEFT JOIN ${devices} ON ${devices.id} = ${P.device_id}
  LEFT JOIN ${branches} ON ${branches.id} = COALESCE(${E.branch_id}, ${devices.branch_id})
  LEFT JOIN ${departments} ON ${departments.id} = ${E.department_id}
  LEFT JOIN ${requests} ON ${requests.id} = ${P.request_id}`;

/** Every punch, newest first. Unmatched PINs have no person; only people who see everyone get them. */
export function transaction(ctx: ReportContext): ReportQuery {
  return {
    inner: sql`SELECT
        to_char(${P.punched_at} AT TIME ZONE ${tz}, 'YYYY-MM-DD HH24:MI:SS') AS "time",
        ${E.employee_code} AS "code", ${fullName} AS "employee",
        ${branches.name} AS "branch", ${departments.name} AS "department",
        (${devices.name} || CASE WHEN ${devices.removed_at} IS NOT NULL THEN ' (removed)' ELSE '' END) AS "device", ${P.device_pin} AS "pin",
        (CASE WHEN ${P.punch_state} = 'UNKNOWN' THEN 'Punch' ELSE initcap(replace(${P.punch_state}::text, '_', ' ')) END) AS "state",
        CASE WHEN ${P.source} = 'WEB' THEN 'App'
             WHEN ${P.source} <> 'MANUAL' THEN 'Device'
             WHEN ${requests.status} = 'APPROVED' THEN 'Manual'
             ELSE 'Manual (not approved)' END AS "source",
        ${P.punched_at} AS "_at", ${P.id} AS "_id"
      ${PUNCH_FROM}
      WHERE ${punchConditions(ctx, { matchedOnly: false })}`,
    order: sql.raw(`r."_at" DESC, r."_id" DESC`),
  };
}

/** The joins for reports that group counted punches by person and day (matched people only). */
const COUNTED_FROM = sql`FROM ${P}
  JOIN ${E} ON ${E.id} = ${P.employee_id}
  JOIN ${branches} ON ${branches.id} = ${E.branch_id}
  JOIN ${departments} ON ${departments.id} = ${E.department_id}
  LEFT JOIN ${devices} ON ${devices.id} = ${P.device_id}
  LEFT JOIN ${requests} ON ${requests.id} = ${P.request_id}`;

const DAY_GROUP = sql`${localDate(P.punched_at)}, ${E.id}, ${branches.id}, ${departments.id}`;

export function timeCard(ctx: ReportContext): ReportQuery {
  return {
    inner: sql`SELECT ${dayColumns(localDate(P.punched_at))},
        count(*)::int AS "count",
        string_agg(${hhmm(P.punched_at)}, ', ' ORDER BY ${P.punched_at}, ${P.id}) AS "times"
      ${COUNTED_FROM}
      WHERE ${punchConditions(ctx, { matchedOnly: true })}
      GROUP BY ${DAY_GROUP}`,
    order: sql.raw(`r."date" DESC, r."employee", r."code"`),
  };
}

export function firstLast(ctx: ReportContext): ReportQuery {
  return {
    inner: sql`SELECT ${dayColumns(localDate(P.punched_at))},
        ${hhmm(sql`min(${P.punched_at})`)} AS "first",
        ${hhmm(sql`max(${P.punched_at})`)} AS "last",
        count(*)::int AS "count"
      ${COUNTED_FROM}
      WHERE ${punchConditions(ctx, { matchedOnly: true })}
      GROUP BY ${DAY_GROUP}`,
    order: sql.raw(`r."date" DESC, r."employee", r."code"`),
  };
}

/**
 * First check-in and last check-out of the day; the time between them when the day is complete. A machine
 * that sends plain punches (no in/out state) is read the way attendance reads it: the first punch is the
 * check-in and, with two or more, the last is the check-out.
 */
export function firstInLastOut(ctx: ReportContext): ReportQuery {
  const firstIn = sql`min(${P.punched_at}) FILTER (WHERE ${P.punch_state} IN ('CHECK_IN', 'UNKNOWN'))`;
  const lastOut = sql`coalesce(
    max(${P.punched_at}) FILTER (WHERE ${P.punch_state} = 'CHECK_OUT'),
    CASE WHEN count(*) FILTER (WHERE ${P.punch_state} = 'UNKNOWN') >= 2 THEN max(${P.punched_at}) FILTER (WHERE ${P.punch_state} = 'UNKNOWN') END
  )`;
  return {
    inner: sql`SELECT ${dayColumns(localDate(P.punched_at))},
        ${hhmm(firstIn)} AS "firstIn",
        ${hhmm(lastOut)} AS "lastOut",
        CASE WHEN ${lastOut} > ${firstIn}
             THEN (extract(epoch FROM ${lastOut} - ${firstIn}) / 60)::int END AS "span"
      ${COUNTED_FROM}
      WHERE ${punchConditions(ctx, { matchedOnly: true })}
      GROUP BY ${DAY_GROUP}`,
    order: sql.raw(`r."date" DESC, r."employee", r."code"`),
  };
}

/**
 * Each check-in with the next check-out after it, per person in time order. A check-in whose
 * next punch is another check-in (or none) is open. A machine that sends plain punches (no in/out
 * state) is read in order within each day: the 1st punch is an in, the 2nd an out, the 3rd an in... The punches read run a few days past
 * the end date so a night shift's check-out is found.
 */
export function pairedPunch(ctx: ReportContext): ReportQuery {
  return {
    inner: sql`WITH raw AS (
        SELECT ${dayColumns(localDate(P.punched_at))},
          ${P.employee_id} AS emp, ${P.id} AS pid,
          ${P.punch_state}::text AS raw_state,
          ${P.punched_at} AS at,
          ${tz} AS zone,
          LAG(${P.punched_at}) OVER (PARTITION BY ${P.employee_id} ORDER BY ${P.punched_at}, ${P.id}) AS prev_at
        ${COUNTED_FROM}
        WHERE ${punchConditions(ctx, { matchedOnly: true, extraDays: 3 })}
          AND ${P.punch_state} IN ('CHECK_IN', 'CHECK_OUT', 'UNKNOWN')
      ), base AS (
        -- A second tap within the duplicate window is dropped, as the attendance engine does.
        SELECT r.*, row_number() OVER (PARTITION BY r.emp, r."date" ORDER BY r.at, r.pid) AS n
        FROM raw r
        WHERE r.prev_at IS NULL OR r.at - r.prev_at >= make_interval(secs => ${DUPLICATE_PUNCH_SECONDS})
      ), eff AS (
        SELECT b.*,
          CASE WHEN b.raw_state = 'UNKNOWN' THEN (CASE WHEN b.n % 2 = 1 THEN 'CHECK_IN' ELSE 'CHECK_OUT' END) ELSE b.raw_state END AS state
        FROM base b
      ), ordered AS (
        SELECT e.*,
          LEAD(e.state) OVER w AS next_state,
          LEAD(e.at) OVER w AS next_at
        FROM eff e
        WINDOW w AS (PARTITION BY e.emp ORDER BY e.at, e.pid)
      )
      SELECT o."date", o."code", o."employee", o."branch", o."department",
        to_char(o.at AT TIME ZONE o.zone, 'YYYY-MM-DD HH24:MI') AS "checkIn",
        CASE WHEN o.next_state = 'CHECK_OUT'
             THEN to_char(o.next_at AT TIME ZONE o.zone, 'YYYY-MM-DD HH24:MI') END AS "checkOut",
        CASE WHEN o.next_state = 'CHECK_OUT'
             THEN (extract(epoch FROM o.next_at - o.at) / 60)::int END AS "minutes",
        CASE WHEN o.next_state = 'CHECK_OUT' THEN 'Paired' ELSE 'Open: no check-out' END AS "result",
        o.at AS "_at"
      FROM ordered o
      WHERE o.state = 'CHECK_IN' AND o."date" <= ${ctx.to}`,
    order: sql.raw(`r."_at" DESC, r."employee"`),
  };
}
