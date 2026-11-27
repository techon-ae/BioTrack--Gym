import { BadRequestException } from "@nestjs/common";
import { organizations, eq, type Database } from "@biometric/db";
import { asPasswordLevel, passwordProblem, type PasswordLevel } from "@biometric/shared";

/** The password strength a company asks for. */
export async function passwordLevelOf(db: Pick<Database, "select">, organizationId: string): Promise<PasswordLevel> {
  const [org] = await db
    .select({ level: organizations.password_level })
    .from(organizations)
    .where(eq(organizations.id, organizationId));
  return asPasswordLevel(org?.level);
}

/** Throws a plain-English 400 when a new password does not meet the company's rule. */
export async function assertPasswordAllowed(
  db: Pick<Database, "select">,
  organizationId: string,
  password: string,
  username?: string | null
): Promise<void> {
  const problem = passwordProblem(password, await passwordLevelOf(db, organizationId), username);
  if (problem) throw new BadRequestException(problem);
}
