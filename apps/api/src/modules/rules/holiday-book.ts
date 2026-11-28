import { holidays, holiday_targets, and, asc, eq, sql, type Database } from "@biometric/db";
import type { HolidayAppliesTo, HolidayRule } from "@biometric/shared";

/** The company's holidays that touch the dates, each with who it is for. */
export async function loadHolidays(
  db: Pick<Database, "select">,
  organizationId: string,
  from: string,
  to: string
): Promise<(HolidayRule & { id: string })[]> {
  const inRange = and(
    eq(holidays.organization_id, organizationId),
    sql`${holidays.start_date} <= ${to}`,
    sql`${holidays.end_date} >= ${from}`
  );
  const [rows, targets] = await Promise.all([
    db
      .select({
        id: holidays.id,
        name: holidays.name,
        startDate: holidays.start_date,
        endDate: holidays.end_date,
        appliesTo: holidays.applies_to,
      })
      .from(holidays)
      .where(inRange)
      .orderBy(asc(holidays.start_date), asc(holidays.name), asc(holidays.id)),
    db
      .select({
        holidayId: holiday_targets.holiday_id,
        targetId: sql<string>`coalesce(${holiday_targets.department_id}, ${holiday_targets.employee_group_id}, ${holiday_targets.employee_id})`,
      })
      .from(holiday_targets)
      .innerJoin(holidays, eq(holidays.id, holiday_targets.holiday_id))
      .where(inRange),
  ]);
  const targetsOf = new Map<string, string[]>();
  for (const t of targets) targetsOf.set(t.holidayId, [...(targetsOf.get(t.holidayId) ?? []), t.targetId]);
  return rows.map((h) => ({ ...h, appliesTo: h.appliesTo as HolidayAppliesTo, targetIds: targetsOf.get(h.id) ?? [] }));
}
