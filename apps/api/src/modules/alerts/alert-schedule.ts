import { addDays } from "@biometric/shared";

export interface AlertSchedule {
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "NONE";
  weekday: number | null;
  monthDay: number | null;
}

/** The days an alert looks at: both ends included, as `YYYY-MM-DD`. */
export interface AlertPeriod {
  start: string;
  end: string;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Day 31 in a short month sends on the last day of that month. */
function sendDayOf(year: number, month: number, monthDay: number): number {
  return Math.min(monthDay, daysInMonth(year, month));
}

/**
 * The period an alert covers when it is due on `today` (`YYYY-MM-DD`, company time),
 * or null when nothing is due today. The period ends yesterday and starts on the
 * previous send day, so consecutive periods never overlap or leave a gap.
 */
export function alertPeriodFor(schedule: AlertSchedule, today: string): AlertPeriod | null {
  const yesterday = addDays(today, -1);

  if (schedule.frequency === "DAILY") {
    return { start: yesterday, end: yesterday };
  }

  if (schedule.frequency === "WEEKLY") {
    if (schedule.weekday === null) return null;
    const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
    return weekday === schedule.weekday ? { start: addDays(today, -7), end: yesterday } : null;
  }

  if (schedule.frequency === "MONTHLY") {
    if (schedule.monthDay === null) return null;
    const [year, month, day] = today.split("-").map(Number);
    if (day !== sendDayOf(year, month, schedule.monthDay)) return null;
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevSendDay = sendDayOf(prevYear, prevMonth, schedule.monthDay);
    return { start: isoDate(prevYear, prevMonth, prevSendDay), end: yesterday };
  }

  return null;
}
