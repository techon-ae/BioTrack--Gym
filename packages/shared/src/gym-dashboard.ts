/**
 * The gym dashboard: which dates a period means, and the shape the API answers with. Pure, so the
 * API and the web agree and the date maths can be tested.
 */
import { addDays, daysBetween, isRealDate } from "./dates.ts";

export const DASHBOARD_PERIODS = ["today", "month", "year", "custom"] as const;
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

export const DASHBOARD_PERIOD_LABEL: Record<DashboardPeriod, string> = {
  today: "Today",
  month: "This month",
  year: "This year",
  custom: "Custom",
};

/** Quick choices for how many days ahead the "expiring" list looks. Any whole number up to MAX_EXPIRY_DAYS also works. */
export const EXPIRY_DAY_CHOICES = [7, 10, 15, 30] as const;
export const MAX_EXPIRY_DAYS = 90;
export type ExpiryDays = number;

/** True for a whole number of days the dashboard accepts (1 to 90). */
export const isExpiryDays = (n: unknown): n is ExpiryDays => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= MAX_EXPIRY_DAYS;

/** Rows in the check-ins list. */
export const CHECKIN_LIST_LIMIT = 8;

/** Longest custom range, so a request stays small. */
export const MAX_DASHBOARD_RANGE_DAYS = 366;

/** Days in the sales trend: the last 7 days up to and including today. */
export const TREND_DAYS = 7;

/** Rows in the expiring list. */
export const EXPIRING_LIST_LIMIT = 8;

/**
 * First and last date a period covers, on the company's own calendar (`today` is its local date).
 * A custom range that is not two real dates in order gives null.
 */
export function dashboardRange(
  period: DashboardPeriod,
  today: string,
  custom?: { from?: string | null; to?: string | null }
): { from: string; to: string } | null {
  switch (period) {
    case "today":
      return { from: today, to: today };
    case "month":
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case "year":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case "custom": {
      const { from, to } = custom ?? {};
      if (!from || !to || !isRealDate(from) || !isRealDate(to) || to < from) return null;
      if (daysBetween(from, to) + 1 > MAX_DASHBOARD_RANGE_DAYS) return null;
      return { from, to };
    }
  }
}

/** The dates of the sales trend, oldest first, ending today. */
export const trendDates = (today: string): string[] =>
  Array.from({ length: TREND_DAYS }, (_, i) => addDays(today, i - (TREND_DAYS - 1)));

export interface DashboardExpiringItem {
  membershipId: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  planName: string;
  endDate: string;
  /** Days left including the end date itself (1 = ends today). */
  daysLeft: number;
  phone: string | null;
}

export interface DashboardCheckInItem {
  memberId: string;
  memberName: string;
  memberCode: string;
  /** Local time at the member's branch, 24-hour "HH:MM". */
  time: string;
  deviceName: string | null;
}

export interface DashboardLowStockItem {
  productId: string;
  name: string;
  sku: string;
  onHand: string;
  reorderLevel: string;
}

/** What the sales, membership and stock cards show. A card is null when the person has no right to it. */
export interface GymDashboard {
  period: DashboardPeriod;
  from: string;
  to: string;
  today: string;
  currency: string;
  /** In the period: membership plus shop sales, shop (POS) sales, membership sales, purchases. */
  sales: { total: string; pos: string | null; subscriptions: string | null; purchases: string | null } | null;
  /** Right now, whatever the period. */
  balances: { receivables: string | null; payables: string | null } | null;
  /** Each number is null when the person may not see it. */
  members: { active: number | null; expiringSoon: number | null; checkInsToday: number | null } | null;
  trend: { date: string; total: string }[] | null;
  expiring: { days: ExpiryDays; total: number; items: DashboardExpiringItem[] } | null;
  /** Today's latest punches, newest first; total counts different members. */
  checkIns: { total: number; items: DashboardCheckInItem[] } | null;
  stock: { lowCount: number; items: DashboardLowStockItem[] } | null;
}
