const LOCAL_TIME = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/;

/** Offset (ms) of `timeZone` from UTC at the given instant. */
function zoneOffsetMs(timeZone: string, utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/**
 * Converts a device wall-clock time ("YYYY-MM-DD HH:mm:ss", in the branch time zone)
 * to a UTC instant cut to whole seconds, plus the local calendar date.
 * Returns null when the text is not a real date and time.
 */
export function localToUtc(local: string, timeZone: string): { at: Date; workDate: string } | null {
  const m = LOCAL_TIME.exec(local);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  const localAsUtc = Date.UTC(y, mo - 1, d, h, mi, s);
  const check = new Date(localAsUtc);
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59 || s > 59) {
    return null; // e.g. 2026-02-31 or 25:00:00
  }

  // Two passes handle daylight-saving boundaries.
  const first = localAsUtc - zoneOffsetMs(timeZone, localAsUtc);
  const at = new Date(localAsUtc - zoneOffsetMs(timeZone, first));
  return { at, workDate: `${m[1]}-${m[2]}-${m[3]}` };
}
