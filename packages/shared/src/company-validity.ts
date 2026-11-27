// A company's "valid until" date: how long it may use BioTrack. Pure date rules, tested without a database.

/** How many days before the end the two warnings go out. */
export const EXPIRY_WARNING_DAYS = { early: 14, late: 3 } as const;

export type ValidityStatus = "NO_END" | "ACTIVE" | "EXPIRING" | "EXPIRED";

export const VALIDITY_STATUS_LABEL: Record<ValidityStatus, string> = {
  NO_END: "No end date",
  ACTIVE: "Active",
  EXPIRING: "Ending soon",
  EXPIRED: "Ended",
};

/** Days from today to the last usable day ("YYYY-MM-DD"): 0 is the last day, negative is past. */
export const daysUntil = (date: string, today: string): number => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);

export function validityStatus(validUntil: string | null | undefined, today: string): ValidityStatus {
  if (!validUntil) return "NO_END";
  const left = daysUntil(validUntil, today);
  if (left < 0) return "EXPIRED";
  return left <= EXPIRY_WARNING_DAYS.early ? "EXPIRING" : "ACTIVE";
}

export interface CompanyValidity {
  /** The last day the company may use the app; null: no end. */
  validUntil: string | null;
  // Each holds the end date it was done for, so a new date starts afresh by itself.
  warnedEarlyFor?: string | null;
  warnedLateFor?: string | null;
  handledFor?: string | null;
}

/**
 * What is due for a company today: a warning 14 and 3 days before the end, or suspension the day after.
 * Each happens once for one end date, so a company reactivated by hand stays active.
 */
export function expiryAction(
  company: CompanyValidity,
  today: string
): { kind: "warn"; stage: "early" | "late"; daysLeft: number } | { kind: "suspend" } | null {
  const { validUntil } = company;
  if (!validUntil) return null;
  const daysLeft = daysUntil(validUntil, today);
  if (daysLeft < 0) return company.handledFor === validUntil ? null : { kind: "suspend" };
  if (daysLeft > EXPIRY_WARNING_DAYS.early) return null;
  const stage = daysLeft <= EXPIRY_WARNING_DAYS.late ? "late" : "early";
  const done = stage === "late" ? company.warnedLateFor : company.warnedEarlyFor;
  return done === validUntil ? null : { kind: "warn", stage, daysLeft };
}
