/**
 * Turns rule minutes into words and clock times for the Rules page. Rules are stored
 * as minutes (they apply to many shifts); these helpers only explain them on an
 * example shift. Nothing here is saved.
 */

/** "HH:MM" plus or minus minutes, wrapped around midnight. */
export function shiftClock(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** 0 -> "0 min", 45 -> "45 min", 60 -> "1 h", 90 -> "1 h 30 min". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/**
 * What a late rule means on a shift that starts at `start`, e.g.
 * "Arrive before 10:00: normal. 10:00 or later: half day. 11:00 or later: full day."
 */
export function lateSentence(start: string, half: number | null, full: number | null): string {
  if (half === null && full === null) return "Arriving late never turns the day into a half or full day.";
  if (half !== null && full !== null && half >= full) return "The half-day minutes must be lower than the full-day minutes.";
  const first = half ?? full!;
  const parts = [`Arrive before ${shiftClock(start, first)}: normal day.`];
  if (half !== null) parts.push(`${shiftClock(start, half)} or later: half day.`);
  if (full !== null) parts.push(`${shiftClock(start, full)} or later: full day.`);
  return parts.join(" ");
}

/**
 * What an early-leaving rule means on a shift that ends at `end`, e.g.
 * "Leave after 16:00: normal. 16:00 or earlier: half day."
 */
export function earlySentence(end: string, half: number | null, full: number | null): string {
  if (half === null && full === null) return "Leaving early never turns the day into a half or full day.";
  if (half !== null && full !== null && half >= full) return "The half-day minutes must be lower than the full-day minutes.";
  const first = half ?? full!;
  const parts = [`Leave after ${shiftClock(end, -first)}: normal day.`];
  if (half !== null) parts.push(`${shiftClock(end, -half)} or earlier: half day.`);
  if (full !== null) parts.push(`${shiftClock(end, -full)} or earlier: full day.`);
  return parts.join(" ");
}

/** "Counts 1 h or more, up to 8 h a day." for an overtime range. */
export function overtimeSentence(min: number | null, max: number | null, per: "day" | "week"): string {
  if (min === null && max === null) return `Every extra minute counts, with no limit per ${per}.`;
  if (min !== null && max !== null && min > max) return "The minimum cannot be above the maximum.";
  const from = min !== null ? `Counts when it reaches ${formatDuration(min)}` : "Every extra minute counts";
  return max !== null ? `${from}, up to ${formatDuration(max)} a ${per}.` : `${from}, with no limit per ${per}.`;
}
