import { branches, departments, devices, employees, punches, sql } from "@biometric/db";
import { fullName, punchConditions, tz, type ReportContext, type ReportQuery } from "../report-sql";

const P = punches;
const E = employees;

/** Punches joined to the person (when matched) and their device. */
const PUNCH_FROM = sql`FROM ${P}
  LEFT JOIN ${E} ON ${E.id} = ${P.employee_id}
  LEFT JOIN ${devices} ON ${devices.id} = ${P.device_id}
  LEFT JOIN ${branches} ON ${branches.id} = COALESCE(${E.branch_id}, ${devices.branch_id})
  LEFT JOIN ${departments} ON ${departments.id} = ${E.department_id}`;

/** Every punch, newest first. Unmatched PINs have no person; only people who see everyone get them. */
export function transaction(ctx: ReportContext): ReportQuery {
  return {
    inner: sql`SELECT
        to_char(${P.punched_at} AT TIME ZONE ${tz}, 'YYYY-MM-DD HH24:MI:SS') AS "time",
        ${E.employee_code} AS "code", ${fullName} AS "employee",
        ${branches.name} AS "branch", ${departments.name} AS "department",
        (${devices.name} || CASE WHEN ${devices.removed_at} IS NOT NULL THEN ' (removed)' ELSE '' END) AS "device", ${P.device_pin} AS "pin",
        (CASE WHEN ${P.punch_state} = 'UNKNOWN' THEN 'Punch' ELSE initcap(replace(${P.punch_state}::text, '_', ' ')) END) AS "state",
        CASE WHEN ${P.source} = 'MANUAL' THEN 'Manual' ELSE 'Device' END AS "source",
        ${P.punched_at} AS "_at", ${P.id} AS "_id"
      ${PUNCH_FROM}
      WHERE ${punchConditions(ctx, { matchedOnly: false })}`,
    order: sql.raw(`r."_at" DESC, r."_id" DESC`),
  };
}
