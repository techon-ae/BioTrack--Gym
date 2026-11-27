import { localDateOf } from "@biometric/shared";

export const EMPLOYMENT_ENDED_MESSAGE = "Your employment has ended, so this account can no longer sign in.";

/**
 * True once the last day of an ended employment is over, by the company's own calendar. An account
 * with no employee record never ends this way.
 */
export const employmentEnded = (status: string | null | undefined, endDate: string | null | undefined, timeZone: string | null | undefined) =>
  status === "TERMINATED" && (!endDate || endDate < localDateOf(new Date(), timeZone || "Asia/Dubai"));
