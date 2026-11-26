import { BadRequestException } from "@nestjs/common";
import { organizations, eq } from "@biometric/db";
import { localDateOf, lockProblem, lockedBefore, type AttendanceLock } from "@biometric/shared";
import type { DbOrTx } from "./recalc-queue.service";

/** The company's lock day and the first open day today, in the company's own time zone. */
export async function readAttendanceLock(db: DbOrTx, organizationId: string, now = new Date()): Promise<AttendanceLock> {
  const [org] = await db
    .select({ lockDay: organizations.attendance_lock_day, tz: organizations.default_timezone })
    .from(organizations)
    .where(eq(organizations.id, organizationId));
  const lockDay = org?.lockDay ?? null;
  return { lockDay, lockedBefore: lockedBefore(localDateOf(now, org?.tz || "UTC"), lockDay) };
}

/** Refuses a change that touches a locked day. */
export async function assertDatesOpen(db: DbOrTx, organizationId: string, dates: string[]): Promise<void> {
  const { lockedBefore: before } = await readAttendanceLock(db, organizationId);
  const problem = lockProblem(dates, before);
  if (problem) throw new BadRequestException(problem);
}
