export type MessageStatus = "SCHEDULED" | "ACTIVE" | "EXPIRED";

const MS_PER_MINUTE = 60_000;

/** When a message stops showing on the device. */
export function getMessageEndsAt(startsAt: Date, durationMinutes: number): Date {
  return new Date(startsAt.getTime() + durationMinutes * MS_PER_MINUTE);
}

/** Pure lifecycle status of a message at a given moment. */
export function getMessageStatus(
  startsAt: Date,
  durationMinutes: number,
  now: Date = new Date()
): MessageStatus {
  if (now < startsAt) return "SCHEDULED";
  return now < getMessageEndsAt(startsAt, durationMinutes) ? "ACTIVE" : "EXPIRED";
}
