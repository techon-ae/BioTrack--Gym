/**
 * Time-zone helper utilities.
 * Centralises all TZ-aware logic so apps never call Intl directly.
 */

const DEFAULT_TZ = "Asia/Dubai";

export function nowInZone(tz: string = DEFAULT_TZ): Date {
  // Returns a Date whose toString reflects the given TZ (useful for logging).
  const str = new Date().toLocaleString("en-US", { timeZone: tz });
  return new Date(str);
}

export function formatTime(
  date: Date,
  tz: string = DEFAULT_TZ,
): string {
  return date.toLocaleTimeString("en-US", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

