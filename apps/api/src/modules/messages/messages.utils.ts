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

/** Escapes LIKE wildcards so user text is matched literally. */
export function toLikePattern(text: string): string {
  return `%${text.trim().replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/** Clamps a requested page number and size into valid bounds. */
export function normalizePage(
  page: number | undefined,
  pageSize: number | undefined,
  defaultSize: number,
  maxSize: number
): { page: number; pageSize: number; offset: number } {
  const size = Math.min(Math.max(Math.floor(pageSize ?? defaultSize) || defaultSize, 1), maxSize);
  const current = Math.max(Math.floor(page ?? 1) || 1, 1);
  return { page: current, pageSize: size, offset: (current - 1) * size };
}
