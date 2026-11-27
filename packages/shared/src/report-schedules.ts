// Scheduled reports: when one is due and which dates it covers. Pure, so it is tested without a database.
import { addDays } from "./shifts.ts";

export const SCHEDULE_FREQUENCIES = ["DAILY", "WEEKLY", "MONTHLY"] as const;
export type ScheduleFrequency = (typeof SCHEDULE_FREQUENCIES)[number];

export const SCHEDULE_PERIODS = ["TODAY", "YESTERDAY", "LAST_7_DAYS", "MONTH_TO_DATE", "LAST_MONTH"] as const;
export type SchedulePeriod = (typeof SCHEDULE_PERIODS)[number];

export const SCHEDULE_PERIOD_LABEL: Record<SchedulePeriod, string> = {
  TODAY: "Today so far",
  YESTERDAY: "Yesterday",
  LAST_7_DAYS: "The last 7 days (to yesterday)",
  MONTH_TO_DATE: "This month so far",
  LAST_MONTH: "Last month",
};

export const SCHEDULE_DESTINATIONS = ["EMAIL", "FTP", "SFTP"] as const;
export type ScheduleDestination = (typeof SCHEDULE_DESTINATIONS)[number];

export const SCHEDULE_FORMATS = ["pdf", "xlsx", "csv"] as const;
export type ScheduleFormat = (typeof SCHEDULE_FORMATS)[number];

export const DEFAULT_PORT: Record<Exclude<ScheduleDestination, "EMAIL">, number> = { FTP: 21, SFTP: 22 };

export const MAX_SCHEDULES = 50;
export const MAX_SCHEDULE_EMAILS = 20;
/** A failed delivery is tried this many times in the day, this far apart. */
export const MAX_SEND_ATTEMPTS = 3;
export const RETRY_MINUTES = 15;

export interface ScheduleTiming {
  frequency: ScheduleFrequency;
  /** 0 = Sunday. Weekly only. */
  weekday: number | null;
  /** 1 to 31; a day past the end of a short month sends on its last day. Monthly only. */
  monthDay: number | null;
  /** "HH:MM", company time. */
  sendTime: string;
}

const lastDayOfMonth = (date: string) => {
  const [y, m] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** Whether the schedule sends on this date (company time). */
export function isSendDay(timing: ScheduleTiming, today: string): boolean {
  if (timing.frequency === "DAILY") return true;
  if (timing.frequency === "WEEKLY") return timing.weekday === new Date(`${today}T00:00:00Z`).getUTCDay();
  if (timing.monthDay === null) return false;
  return Number(today.slice(8, 10)) === Math.min(timing.monthDay, lastDayOfMonth(today));
}

/** Due: a send day, the send time has passed, and nothing was sent for today yet. */
export function isScheduleDue(timing: ScheduleTiming, today: string, time: string, lastRunOn: string | null): boolean {
  return lastRunOn !== today && time >= timing.sendTime && isSendDay(timing, today);
}

/** The dates a report sent today covers, both ends included. */
export function schedulePeriod(period: SchedulePeriod, today: string): { from: string; to: string } {
  const yesterday = addDays(today, -1);
  switch (period) {
    case "TODAY":
      return { from: today, to: today };
    case "YESTERDAY":
      return { from: yesterday, to: yesterday };
    case "LAST_7_DAYS":
      return { from: addDays(today, -7), to: yesterday };
    case "MONTH_TO_DATE":
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case "LAST_MONTH": {
      const end = addDays(`${today.slice(0, 7)}-01`, -1);
      return { from: `${end.slice(0, 7)}-01`, to: end };
    }
  }
}

/** A file name that is safe on every server: letters, digits, dash and underscore. */
export function scheduleFileName(name: string, from: string, to: string, format: ScheduleFormat): string {
  const safe = name.trim().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "report";
  return `${safe}_${from === to ? from : `${from}_to_${to}`}.${format}`;
}
