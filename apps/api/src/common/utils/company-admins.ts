import { ConflictException } from "@nestjs/common";
import { members, organizations, users, and, eq, type Database } from "@biometric/db";

/**
 * Refuses a change that would leave a company with no Company Admin able to sign in: switching off,
 * demoting or ending the employment of the last one. Call it inside the transaction that makes the
 * change; the lock on the company makes two such changes made at once wait for each other.
 */
export async function assertAnotherCompanyAdmin(
  tx: Pick<Database, "select">,
  organizationId: string,
  leaving: { userId?: string; memberId?: string }
): Promise<void> {
  await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, organizationId)).for("update");
  const admins = await tx
    .select({ userId: users.id, memberId: users.member_id, employment: members.status })
    .from(users)
    .leftJoin(members, eq(users.member_id, members.id))
    .where(and(eq(users.organization_id, organizationId), eq(users.role, "COMPANY_ADMIN"), eq(users.is_active, true)));

  const leaves = (a: (typeof admins)[number]) =>
    a.userId === leaving.userId || (Boolean(leaving.memberId) && a.memberId === leaving.memberId);
  if (!admins.some(leaves)) return;
  if (!admins.some((a) => !leaves(a) && a.employment !== "TERMINATED")) {
    throw new ConflictException("This is the last active Company Admin. Make someone else Company Admin first.");
  }
}
