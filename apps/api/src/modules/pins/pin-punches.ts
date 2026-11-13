import { sql } from "@biometric/db";
import type { DbOrTx } from "../attendance-queue/recalc-queue.service";

/**
 * Gives an employee the punches that arrived with their PIN while nobody owned it, but only
 * those inside their employment dates (in the punching machine's branch time zone), and
 * queues those days (plus the day either side, for night shifts) for recalculation.
 * Punches are append-only; only `employee_id` may change. Returns how many were linked.
 */
export async function linkOrphanPunches(db: DbOrTx, organizationId: string, employeeId: string): Promise<number> {
  const result = await db.execute(sql`
    WITH linked AS (
      UPDATE punches p SET employee_id = e.id
      FROM employees e, devices d, branches b
      WHERE e.id = ${employeeId}::uuid AND e.organization_id = ${organizationId}::uuid
        AND p.organization_id = e.organization_id AND p.device_pin = e.device_pin AND p.employee_id IS NULL
        AND d.id = p.device_id AND b.id = d.branch_id
        AND (e.join_date IS NULL OR (p.punched_at AT TIME ZONE b.timezone)::date >= e.join_date)
        AND (e.end_date IS NULL OR (p.punched_at AT TIME ZONE b.timezone)::date <= e.end_date)
      RETURNING (p.punched_at AT TIME ZONE b.timezone)::date AS local_date
    ),
    queued AS (
      INSERT INTO attendance_recalc_queue (organization_id, employee_id, work_date)
      SELECT DISTINCT ${organizationId}::uuid, ${employeeId}::uuid, l.local_date + s.o
      FROM linked l CROSS JOIN (VALUES (-1), (0), (1)) AS s(o)
      ON CONFLICT (employee_id, work_date) DO UPDATE
        SET queued_at = clock_timestamp(), not_before = now(), attempts = 0, last_error = NULL
      RETURNING 1
    )
    SELECT count(*)::int AS n FROM linked
  `);
  return (result.rows[0] as { n: number } | undefined)?.n ?? 0;
}
