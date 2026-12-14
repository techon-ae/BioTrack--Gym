import { ConflictException, UnauthorizedException } from "@nestjs/common";
import { audit_logs } from "@biometric/db";
import type { DbOrTx } from "../../common/utils/db-or-tx";
import { pgCode } from "../../common/pg-error";
import type { UserResponseDto } from "../auth/dto/user-response.dto";

/** The signed-in person's company. */
export const orgOf = (user: UserResponseDto): string => {
  if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
  return user.organizationId;
};

/** Runs a write, turning a duplicate name into a clear 409. */
export async function uniqueName<T>(what: string, name: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (err) {
    if (pgCode(err) === "23505") throw new ConflictException(`${what} "${name}" already exists.`);
    throw err;
  }
}

/** Runs a delete, turning "still used" into a clear 409 that suggests switching it off. */
export async function deleteUnused<T>(what: string, remove: () => Promise<T>): Promise<T> {
  try {
    return await remove();
  } catch (err) {
    if (pgCode(err) === "23503") throw new ConflictException(`This ${what} is already used, so it cannot be deleted. Switch it off instead.`);
    throw err;
  }
}

/** One activity-log line. Never holds amounts or personal details. */
export function auditLine(user: UserResponseDto, action: string, entity: string, entityId: string, details?: Record<string, unknown>) {
  return {
    organization_id: orgOf(user),
    user_id: user.id,
    action,
    entity,
    entity_id: entityId,
    details: details ?? null,
  };
}

export async function writeAudit(db: DbOrTx, line: ReturnType<typeof auditLine>): Promise<void> {
  await db.insert(audit_logs).values(line);
}
