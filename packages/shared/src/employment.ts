import { localDateOf } from "./shifts.ts";

/**
 * True once the last day of an ended employment is over, by the calendar of the given time zone.
 * An account with no employee record (no status) never ends this way.
 */
export const employmentEnded = (
  status: string | null | undefined,
  endDate: string | null | undefined,
  timeZone: string | null | undefined,
  now: Date = new Date()
) => status === "TERMINATED" && (!endDate || endDate < localDateOf(now, timeZone || "Asia/Dubai"));

/** One employee as a holder of a User ID. */
export interface PinHolder {
  pin: string;
  status: string;
  endDate: string | null;
  /** Time zone of the employee's branch. */
  timeZone: string | null;
}

/**
 * User IDs that must come off the terminals: everyone holding the ID has finished their last
 * working day. An ID given to someone else since then stays.
 */
export function endedPins(holders: readonly PinHolder[], now: Date = new Date()): Set<string> {
  const ended = new Set<string>();
  const kept = new Set<string>();
  for (const h of holders) (employmentEnded(h.status, h.endDate, h.timeZone, now) ? ended : kept).add(h.pin);
  for (const pin of kept) ended.delete(pin);
  return ended;
}
