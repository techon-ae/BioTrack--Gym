import { formatInstantTime } from "@biometric/ui";
/** Calendar helpers for the attendance pages. Dates are "YYYY-MM-DD" in the viewer's own calendar. */

const pad = (n: number) => String(n).padStart(2, "0");

export const toDateString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const today = () => toDateString(new Date());

export function shiftDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return toDateString(new Date(y, m - 1, d + days));
}

/** Quick date choices. "week" is the last 7 days; this and last week start on Monday. */
export type RangePreset = "today" | "yesterday" | "week" | "this_week" | "last_week" | "month" | "last_month" | "custom";

export const PRESET_LABEL: Record<RangePreset, string> = {
  today: "Today",
  yesterday: "Yesterday",
  week: "Last 7 days",
  this_week: "This week",
  last_week: "Last week",
  month: "This month",
  last_month: "Last month",
  custom: "Custom",
};

/** The range inside a sentence: "attended today", "attended this month". */
export const RANGE_PHRASE: Record<RangePreset, string> = {
  today: "today",
  yesterday: "yesterday",
  week: "in the last 7 days",
  this_week: "this week",
  last_week: "last week",
  month: "this month",
  last_month: "last month",
  custom: "in these dates",
};

/** Monday of the week holding `date`. */
function mondayOf(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const weekday = new Date(y, m - 1, d).getDay(); // 0 Sunday
  return shiftDays(date, -((weekday + 6) % 7));
}

export function presetRange(preset: Exclude<RangePreset, "custom">): { from: string; to: string } {
  const t = today();
  switch (preset) {
    case "today":
      return { from: t, to: t };
    case "yesterday":
      return { from: shiftDays(t, -1), to: shiftDays(t, -1) };
    case "week":
      return { from: shiftDays(t, -6), to: t };
    case "this_week":
      return { from: mondayOf(t), to: t };
    case "last_week": {
      const monday = shiftDays(mondayOf(t), -7);
      return { from: monday, to: shiftDays(monday, 6) };
    }
    case "month":
      return { from: `${t.slice(0, 8)}01`, to: t };
    case "last_month": {
      const lastOfPrevious = shiftDays(`${t.slice(0, 8)}01`, -1);
      return { from: `${lastOfPrevious.slice(0, 8)}01`, to: lastOfPrevious };
    }
  }
}

/** Days from `from` to `to`, both included. */
export const daysInRange = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** What is wrong with a date range, in words, or null when it can be used. */
export function rangeProblem(from: string, to: string, maxDays: number): string | null {
  if (!from || !to) return "Pick both dates.";
  if (to < from) return "The end date cannot be before the start date.";
  if (daysInRange(from, to) > maxDays) return `Pick at most ${maxDays} days.`;
  return null;
}

/** First and last day of the month that contains `date`. */
export function monthRange(date: string): { from: string; to: string } {
  const [y, m] = date.split("-").map(Number);
  return { from: `${y}-${pad(m)}-01`, to: toDateString(new Date(y, m, 0)) };
}

/** "Tue, 10 Nov" (or with the year when it is not this year). */
export function formatDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const value = new Date(y, m - 1, d);
  return value.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(y !== new Date().getFullYear() ? { year: "numeric" } : {}),
  });
}

/** A heading for the dates shown: "Thursday, 12 November" for one day, "1 Nov to 12 Nov" for a range. */
export function rangeTitle(from: string, to: string): string {
  const at = (date: string) => {
    const [y, m, d] = date.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  if (from === to) {
    return at(from).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  }
  const short = (date: string) => at(date).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return `${short(from)} to ${short(to)}`;
}

/** "November 2026". */
export const formatMonth = (date: string) => {
  const [y, m] = date.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
};

/** Local time of an instant in a time zone, as the person chose to read it ("9:05 AM" or "09:05"). */
export function clockIn(iso: string | null, timeZone: string): string {
  if (!iso) return "";
  return formatInstantTime(iso, { timeZone });
}

/** Local calendar date of an instant in a time zone. */
export function dateIn(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso)
  );
}
