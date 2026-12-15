import { WEEKDAY_SHORT } from "./memberships.ts";

/** One membership of a person, as the door desk needs it to judge a visit. */
export interface VisitMembership {
  planName: string;
  /** Status today: ACTIVE, STOPPED, PENDING, EXPIRED. */
  status: string;
  /** Weekdays (0 = Sunday) the person may come; null = every day. */
  permittedDays: readonly number[] | null;
  visitLimit: number | null;
  /** Days with a visit inside the membership dates, today included once recorded. */
  visitsUsed: number;
}

export interface VisitVerdict {
  allowed: boolean;
  /** Why not (null when allowed). */
  reason: string | null;
  /** The membership that lets them in (or the closest one), for the screen. */
  planName: string | null;
}

/**
 * Whether a person may come in on a weekday: they need a running membership that allows that
 * weekday and still has visits left. Used for the live monitor and manual entrance; the door
 * itself follows `memberDoorAccess`.
 */
export function visitVerdict(memberships: readonly VisitMembership[], weekday: number): VisitVerdict {
  if (memberships.length === 0) return { allowed: false, reason: "No membership", planName: null };
  const running = memberships.filter((m) => m.status === "ACTIVE");
  if (running.length === 0) {
    const first = memberships[0];
    const why = first.status === "STOPPED" ? "Membership is stopped" : first.status === "PENDING" ? "Membership has not started" : "Membership expired";
    return { allowed: false, reason: why, planName: first.planName };
  }
  const onDay = running.filter((m) => !m.permittedDays || m.permittedDays.includes(weekday));
  if (onDay.length === 0) return { allowed: false, reason: `Plan does not allow ${WEEKDAY_SHORT[weekday]}`, planName: running[0].planName };
  const withVisits = onDay.find((m) => m.visitLimit == null || m.visitsUsed <= m.visitLimit);
  if (!withVisits) {
    const m = onDay[0];
    return { allowed: false, reason: `Visit limit reached (${m.visitsUsed} of ${m.visitLimit})`, planName: m.planName };
  }
  return { allowed: true, reason: null, planName: withVisits.planName };
}
