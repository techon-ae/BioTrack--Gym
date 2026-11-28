import { isWholeDayRequest, leaveTypeLabel, daysBetween, storedToInput, type PunchState, type RequestItem } from "@biometric/shared";
import { formatInstantDateTime } from "@biometric/ui";

export const PUNCH_STATE_LABEL: Record<PunchState, string> = {
  CHECK_IN: "Check in",
  CHECK_OUT: "Check out",
  BREAK_OUT: "Break out",
  BREAK_IN: "Break in",
  OT_IN: "Overtime in",
  OT_OUT: "Overtime out",
  UNKNOWN: "Unknown",
};

/** "2026-11-09" -> "Mon 9 Nov 2026". */
export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const formatMinutes = (m: number) => {
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return h === 0 ? `${rest} min` : rest === 0 ? `${h} h` : `${h} h ${rest} min`;
};

/**
 * When the request is for, in the employee's branch time:
 * "Mon 9 Nov 2026, 19:00", "Tue 10 Nov 2026 to Thu 12 Nov 2026" or "Mon 9 Nov 2026, 17:00 to 19:00".
 */
export function describeWhen(r: RequestItem): { main: string; sub: string } {
  const local = storedToInput(r, r.timezone);
  if (r.type === "MANUAL_LOG" && local.punchTime) {
    return {
      main: `${formatDate(local.punchTime.slice(0, 10))}, ${local.punchTime.slice(11)}`,
      sub: PUNCH_STATE_LABEL[r.punchState ?? "UNKNOWN"],
    };
  }
  if (isWholeDayRequest(r.type) && local.startDate && local.endDate) {
    const days = daysBetween(local.startDate, local.endDate) + 1;
    const kind = r.type === "SHIFT_CHANGE" ? (r.shiftName ?? "Deleted shift") : r.leaveType ? leaveTypeLabel(r.leaveType) : null;
    return {
      main: days === 1 ? formatDate(local.startDate) : `${formatDate(local.startDate)} to ${formatDate(local.endDate)}`,
      sub: `${kind ? `${kind}, ` : ""}${days} ${days === 1 ? "day" : "days"}`,
    };
  }
  if (local.startAt && local.endAt) {
    const sameDay = local.startAt.slice(0, 10) === local.endAt.slice(0, 10);
    const minutes = Math.round((Date.parse(r.endAt!) - Date.parse(r.startAt!)) / 60_000);
    return {
      main: sameDay
        ? `${formatDate(local.startAt.slice(0, 10))}, ${local.startAt.slice(11)} to ${local.endAt.slice(11)}`
        : `${formatDate(local.startAt.slice(0, 10))} ${local.startAt.slice(11)} to ${formatDate(local.endAt.slice(0, 10))} ${local.endAt.slice(11)}`,
      sub: formatMinutes(minutes),
    };
  }
  return { main: "-", sub: "" };
}

/** A timestamp as local date and time in the viewer's browser, for "added" and "decided" columns. */
export function formatStamp(iso: string | null): string {
  if (!iso) return "";
  return formatInstantDateTime(iso, { year: false });
}
