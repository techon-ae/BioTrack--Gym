import { users, inArray, sql, type Database } from "@biometric/db";

/**
 * Counts one wrong password on each of these accounts; the fifth locks an account for 15 minutes. One
 * statement, so attempts sent at the same moment all count (both sides of SET read the old row, so the
 * lock decision matches the new count).
 */
export async function countFailedAttempt(db: Pick<Database, "update">, userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;
  await db
    .update(users)
    .set({
      failed_login_count: sql`coalesce(${users.failed_login_count}, 0) + 1`,
      locked_until: sql`case when coalesce(${users.failed_login_count}, 0) + 1 >= 5 then now() + interval '15 minutes' else null end`,
    })
    .where(inArray(users.id, userIds));
}
