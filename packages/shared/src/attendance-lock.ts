/**
 * Attendance period lock (pure functions), after BioTime's "lock date" setting: from that day of
 * each month, the month before is closed. Saved attendance of a closed month is never worked out
 * again, and requests (leave, missed punches, overtime, training) that touch it cannot be added,
 * approved or revoked. Only a company admin changes the day, as in BioTime's system settings.
 */

/** Highest lock day, so every month has it. */
export const MAX_LOCK_DAY = 28;

export interface AttendanceLock {
  /** Day of the month from which the previous month is closed. Null: nothing is locked. */
  lockDay: number | null;
  /** First day still open ("YYYY-MM-DD"); every earlier day is locked. Null: nothing is locked. */
  lockedBefore: string | null;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** First open day for `today` ("YYYY-MM-DD", company time): this month from the lock day on, else last month. */
export function lockedBefore(today: string, lockDay: number | null): string | null {
  if (!lockDay) return null;
  const [y, m, d] = today.split("-").map(Number);
  if (d >= lockDay) return `${y}-${pad(m)}-01`;
  return m === 1 ? `${y - 1}-12-01` : `${y}-${pad(m - 1)}-01`;
}

export const isLocked = (date: string, before: string | null): boolean => before !== null && date < before;

/** Why these dates cannot change, or null when none is locked. */
export function lockProblem(dates: readonly string[], before: string | null): string | null {
  const locked = dates.filter((d) => isLocked(d, before));
  if (locked.length === 0) return null;
  return `Attendance before ${before} is locked (${locked[0]}${locked.length > 1 ? ` and ${locked.length - 1} more day(s)` : ""}). A company admin can change the lock day in Settings.`;
}

export function validateLockDay(day: number | null): string | null {
  if (day === null) return null;
  return Number.isInteger(day) && day >= 1 && day <= MAX_LOCK_DAY ? null : `The lock day must be 1 to ${MAX_LOCK_DAY}.`;
}
