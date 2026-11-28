import { users, eq, type Database } from "@biometric/db";

/** Turns two-step sign-in off for an account and forgets its secret and recovery codes. */
export async function clearTwoStep(db: Pick<Database, "update">, userId: string): Promise<void> {
  await db
    .update(users)
    .set({ totp_secret: null, totp_enabled_at: null, totp_last_step: null, totp_recovery_hashes: null, updated_at: new Date() })
    .where(eq(users.id, userId));
}
