import { addDays, daysBetween } from "./dates.ts";

/**
 * Membership rules shared by the API and the web: how long a plan runs, what a discount
 * takes off, which expiry group a membership is in, and how stopping (freezing),
 * activating and renewing move the dates. Dates are "YYYY-MM-DD"; the end date is the
 * last day the member may come.
 */

export const DURATION_UNITS = ["DAY", "WEEK", "MONTH", "YEAR"] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

export const DURATION_UNIT_LABEL: Record<DurationUnit, [string, string]> = {
  DAY: ["day", "days"],
  WEEK: ["week", "weeks"],
  MONTH: ["month", "months"],
  YEAR: ["year", "years"],
};

export const durationText = (value: number, unit: DurationUnit) =>
  `${value} ${DURATION_UNIT_LABEL[unit][value === 1 ? 0 : 1]}`;

export const SUBSCRIPTION_STATUSES = ["PENDING", "ACTIVE", "STOPPED", "EXPIRED", "CANCELLED"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  PENDING: "Not started",
  ACTIVE: "Active",
  STOPPED: "Stopped",
  EXPIRED: "Expired",
  CANCELLED: "Cancelled",
};

export const PAYMENT_METHOD_KINDS = ["CASH", "CARD", "BANK_TRANSFER", "ONLINE", "CHEQUE", "OTHER"] as const;
export type PaymentMethodKind = (typeof PAYMENT_METHOD_KINDS)[number];
export const PAYMENT_METHOD_KIND_LABEL: Record<PaymentMethodKind, string> = {
  CASH: "Cash",
  CARD: "Card",
  BANK_TRANSFER: "Bank transfer",
  ONLINE: "Online",
  CHEQUE: "Cheque",
  OTHER: "Other",
};

export const DISCOUNT_TYPES = ["PERCENT", "AMOUNT"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];
export const DISCOUNT_SCOPES = ["ALL", "SUBSCRIPTION", "PRODUCT"] as const;
export type DiscountScope = (typeof DISCOUNT_SCOPES)[number];
export const DISCOUNT_SCOPE_LABEL: Record<DiscountScope, string> = {
  ALL: "Everything",
  SUBSCRIPTION: "Memberships",
  PRODUCT: "Shop items",
};

/** Weekday short names, Sunday first (the numbers stored in permitted_days). */
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** "Every day" for null or all seven days, else the short names, e.g. "Mon, Wed, Fri". */
export function permittedDaysText(days: readonly number[] | null | undefined): string {
  if (!days || days.length === 7) return "Every day";
  if (days.length === 0) return "No days";
  return [...days].sort((a, b) => a - b).map((d) => WEEKDAY_SHORT[d]).join(", ");
}

/** Sorted, unique weekdays; null when every day is allowed. Throws on a number outside 0 to 6. */
export function normalizePermittedDays(days: readonly number[] | null | undefined): number[] | null {
  if (!days) return null;
  const unique = [...new Set(days)].sort((a, b) => a - b);
  if (unique.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw new Error("Weekdays are 0 (Sunday) to 6.");
  if (unique.length === 0) throw new Error("Choose at least one weekday.");
  return unique.length === 7 ? null : unique;
}

function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  // 31 January + 1 month = 28/29 February, never 3 March.
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** Last day of a plan that starts on `start`: a 1-month plan from 15 Jan ends on 14 Feb. */
export function planEndDate(start: string, value: number, unit: DurationUnit): string {
  if (!Number.isInteger(value) || value <= 0) throw new Error("A plan lasts at least one day.");
  switch (unit) {
    case "DAY":
      return addDays(start, value - 1);
    case "WEEK":
      return addDays(start, value * 7 - 1);
    case "MONTH":
      return addDays(addMonths(start, value), -1);
    case "YEAR":
      return addDays(addMonths(start, value * 12), -1);
  }
}

/** Amounts in cents (integers), so sums never drift. */
export const toCents = (amount: string | number): number => Math.round(Number(amount) * 100);
export const fromCents = (cents: number): string => (cents / 100).toFixed(2);

/** What a discount takes off a price, in cents, never more than the price. */
export function discountCents(priceCents: number, discount: { type: DiscountType; value: string | number } | null): number {
  if (!discount || priceCents <= 0) return 0;
  const off = discount.type === "PERCENT" ? Math.round((priceCents * Number(discount.value)) / 100) : toCents(discount.value);
  return Math.max(0, Math.min(priceCents, off));
}

/** Whether a discount may be used today on a membership. */
export function discountUsable(
  discount: { isActive: boolean; appliesTo: DiscountScope; validFrom: string | null; validUntil: string | null },
  today: string,
  on: "SUBSCRIPTION" | "PRODUCT" = "SUBSCRIPTION"
): boolean {
  if (!discount.isActive) return false;
  if (discount.appliesTo !== "ALL" && discount.appliesTo !== on) return false;
  if (discount.validFrom && today < discount.validFrom) return false;
  if (discount.validUntil && today > discount.validUntil) return false;
  return true;
}

export const EXPIRY_FILTERS = ["ALL", "WEEK", "MONTH", "EXPIRED"] as const;
export type ExpiryFilter = (typeof EXPIRY_FILTERS)[number];
export const EXPIRY_FILTER_LABEL: Record<ExpiryFilter, string> = {
  ALL: "All",
  WEEK: "Ending in 7 days",
  MONTH: "Ending in 30 days",
  EXPIRED: "Expired",
};

/** Days left including today: 0 = ends today is 1, already ended is 0 or less. */
export const daysLeft = (endDate: string, today: string) => daysBetween(today, endDate) + 1;

/** The status a membership has today, from its saved status and dates. */
export function currentStatus(
  sub: { status: SubscriptionStatus; startDate: string; endDate: string },
  today: string
): SubscriptionStatus {
  if (sub.status === "CANCELLED" || sub.status === "STOPPED") return sub.status;
  if (today > sub.endDate) return "EXPIRED";
  if (today < sub.startDate) return "PENDING";
  return "ACTIVE";
}

/** Date range of end dates for an expiry filter (inclusive), or null for "all". */
export function expiryRange(filter: ExpiryFilter, today: string): { from?: string; to?: string } | null {
  switch (filter) {
    case "ALL":
      return null;
    case "WEEK":
      return { from: today, to: addDays(today, 6) };
    case "MONTH":
      return { from: today, to: addDays(today, 29) };
    case "EXPIRED":
      return { to: addDays(today, -1) };
  }
}

/** Why a membership cannot be stopped today, or null when it can. */
export function stopProblem(
  sub: { status: SubscriptionStatus; startDate: string; endDate: string; stopDaysUsed: number; maxStopDays: number },
  today: string
): string | null {
  const status = currentStatus(sub, today);
  if (status !== "ACTIVE") return "Only an active membership can be stopped.";
  if (sub.stopDaysUsed >= sub.maxStopDays) return "This membership has no stop days left.";
  return null;
}

/**
 * Activating a stopped membership: the days it was stopped (up to the days left to stop)
 * are added to the end date. Stopped today and activated today counts no day.
 */
export function activation(
  sub: { endDate: string; stoppedOn: string; stopDaysUsed: number; maxStopDays: number },
  today: string
): { stoppedDays: number; newEndDate: string; stopDaysUsed: number } {
  const stopped = Math.max(0, daysBetween(sub.stoppedOn, today));
  const allowed = Math.max(0, sub.maxStopDays - sub.stopDaysUsed);
  const counted = Math.min(stopped, allowed);
  return { stoppedDays: counted, newEndDate: addDays(sub.endDate, counted), stopDaysUsed: sub.stopDaysUsed + counted };
}

/** A renewal starts the day after the old end, or today when that has already passed. */
export const renewalStart = (oldEndDate: string, today: string): string => {
  const next = addDays(oldEndDate, 1);
  return next > today ? next : today;
};

/** "MS-000012" from the prefix and a running number. */
export const membershipInvoiceNumber = (n: number) => `MS-${String(n).padStart(6, "0")}`;
