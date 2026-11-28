import * as bcrypt from "bcryptjs";
import { password_reset_tokens, sessions, users, and, eq, sql, type Database } from "@biometric/db";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Stores a company account's new password, unlocks the account, ends its other sessions and cancels
 * open reset links. Whoever sets a password goes through here.
 */
export async function applyNewPassword(tx: Tx, userId: string, password: string, keepTokenHash?: string): Promise<void> {
  await tx
    .update(users)
    .set({
      password_hash: await bcrypt.hash(password, 10),
      password_changed_at: new Date(),
      failed_login_count: 0,
      locked_until: null,
      updated_at: new Date(),
    })
    .where(eq(users.id, userId));
  await tx
    .update(sessions)
    .set({ revoked_at: new Date() })
    .where(
      and(
        eq(sessions.user_id, userId),
        sql`${sessions.revoked_at} IS NULL`,
        keepTokenHash ? sql`${sessions.token_hash} <> ${keepTokenHash}` : undefined
      )
    );
  await tx
    .update(password_reset_tokens)
    .set({ used_at: new Date() })
    .where(and(eq(password_reset_tokens.user_id, userId), sql`${password_reset_tokens.used_at} IS NULL`));
}
