import { sql } from "@biometric/db";

/** Anything that can run a query: the database or a transaction. */
type Runner = { execute: (query: ReturnType<typeof sql>) => PromiseLike<unknown> };

/**
 * Recounts the visits of these people on their memberships: one visit is a local day (branch time
 * zone) with at least one punch inside the membership's dates. A recount instead of "+1", so a
 * resent punch, many punches in a day or a late-linked punch never count twice.
 */
export async function refreshVisits(runner: Runner, organizationId: string, memberIds: readonly string[]): Promise<void> {
  const ids = [...new Set(memberIds)];
  if (ids.length === 0) return;
  await runner.execute(sql`
    UPDATE member_subscriptions s SET visits_used = (
      SELECT count(DISTINCT (p.punched_at AT TIME ZONE b.timezone)::date)
      FROM punches p
      LEFT JOIN devices d ON d.id = p.device_id
      JOIN members m ON m.id = p.member_id
      JOIN branches b ON b.id = coalesce(d.branch_id, m.branch_id)
      WHERE p.member_id = s.member_id
        AND p.device_pin IS DISTINCT FROM '0'
        AND (p.punched_at AT TIME ZONE b.timezone)::date BETWEEN s.start_date AND s.end_date
    )
    WHERE s.organization_id = ${organizationId}::uuid
      AND s.status <> 'CANCELLED'
      AND s.member_id IN (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})
  `);
}
