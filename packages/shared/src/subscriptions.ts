// Subscription plans and the subscriptions companies are given. Pure date rules, tested without a database.
import { addDays } from "./shifts.ts";

export const BILLING_PERIODS = ["MONTHLY", "YEARLY"] as const;
export type BillingPeriod = (typeof BILLING_PERIODS)[number];

export const BILLING_PERIOD_LABEL: Record<BillingPeriod, string> = { MONTHLY: "Monthly", YEARLY: "Yearly" };

/** A subscription within this many days of its end is "ending soon". */
export const EXPIRING_DAYS = 14;

export type SubscriptionStatus = "UPCOMING" | "ACTIVE" | "EXPIRING" | "EXPIRED" | "CANCELLED";

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  UPCOMING: "Starts later",
  ACTIVE: "Active",
  EXPIRING: "Ending soon",
  EXPIRED: "Ended",
  CANCELLED: "Cancelled",
};

export interface SubscriptionDates {
  /** "YYYY-MM-DD", both days included. */
  startsOn: string;
  endsOn: string;
  cancelledAt?: string | Date | null;
}

export function subscriptionStatus(s: SubscriptionDates, today: string): SubscriptionStatus {
  if (s.cancelledAt) return "CANCELLED";
  if (today < s.startsOn) return "UPCOMING";
  if (today > s.endsOn) return "EXPIRED";
  return s.endsOn <= addDays(today, EXPIRING_DAYS) ? "EXPIRING" : "ACTIVE";
}

/**
 * The subscription that describes a company today: the one covering today, else the next one to start,
 * else the one that ended last. Cancelled ones do not count.
 */
export function currentSubscription<T extends SubscriptionDates>(list: readonly T[], today: string): T | null {
  const live = list.filter((s) => !s.cancelledAt);
  const covering = live.find((s) => s.startsOn <= today && today <= s.endsOn);
  if (covering) return covering;
  const upcoming = live.filter((s) => s.startsOn > today).sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0];
  if (upcoming) return upcoming;
  return live.slice().sort((a, b) => b.endsOn.localeCompare(a.endsOn))[0] ?? null;
}

/** The last day of one billing period that starts on `startsOn` (31 January monthly ends 28 February). */
export function periodEnd(startsOn: string, period: BillingPeriod): string {
  const [year, month, day] = startsOn.split("-").map(Number);
  const months = period === "YEARLY" ? 12 : 1;
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  const next = target.toISOString().slice(0, 10);
  // A shorter month has no such day: its last day closes the period.
  return day > lastDay ? next : addDays(next, -1);
}
