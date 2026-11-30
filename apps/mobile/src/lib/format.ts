import { daysBetween, isWholeDayRequest, leaveTypeLabel, storedToInput, type PunchState, type RequestItem } from "@biometric/shared";

/** The account's 12 or 24 hour choice (set at sign-in). */
let hour12 = true;
export const setHour12 = (next: boolean) => {
  hour12 = next;
};

const pad = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// ── Calendar dates ("YYYY-MM-DD"), worked out in UTC so no time zone can move them ──

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Today on this phone. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const addDays = (date: string, days: number) => iso(new Date(utc(date).getTime() + days * 86_400_000));
export const weekdayOf = (date: string) => utc(date).getUTCDay();
export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;

export function addMonths(date: string, months: number): string {
  const d = utc(monthStart(date));
  d.setUTCMonth(d.getUTCMonth() + months);
  return iso(d);
}

export const monthEnd = (date: string) => addDays(addMonths(date, 1), -1);

/** "Mon 9 Nov" (add the year with `year`). */
export function formatDate(date: string, year = false): string {
  const d = utc(date);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year ? ` ${d.getUTCFullYear()}` : ""}`;
}

/** "November 2026". */
export const formatMonth = (date: string) => `${LONG_MONTHS[utc(date).getUTCMonth()]} ${date.slice(0, 4)}`;

// ── Times ──

/** "13:05" as the person reads it: "1:05 PM" or "13:05". */
export function formatClock(value: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!m) return value;
  const h = Number(m[1]);
  if (!hour12) return `${pad(h)}:${m[2]}`;
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h >= 12 ? "PM" : "AM"}`;
}

/** Wall-clock date and time of an instant, in `timeZone` (the phone's when not given). */
function partsOf(instant: string, timeZone?: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

export const formatTime = (instant: string | null | undefined, timeZone?: string) =>
  instant ? formatClock(partsOf(instant, timeZone).time) : "-";

export const formatInstantDate = (instant: string, timeZone?: string) => formatDate(partsOf(instant, timeZone).date);

export const formatStamp = (instant: string, timeZone?: string) =>
  `${formatInstantDate(instant, timeZone)}, ${formatTime(instant, timeZone)}`;

/** "7h 45m". */
export function minutesText(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${pad(m)}m` : `${m}m`;
}

// ── Labels ──

export const PUNCH_STATE_LABEL: Record<PunchState, string> = {
  CHECK_IN: "Check in",
  CHECK_OUT: "Check out",
  BREAK_OUT: "Break out",
  BREAK_IN: "Break in",
  OT_IN: "Overtime in",
  OT_OUT: "Overtime out",
  UNKNOWN: "Punch",
};

/** When a request is for, in the employee's branch time (the web app's wording). */
export function describeWhen(r: RequestItem): { main: string; sub: string } {
  const local = storedToInput(r, r.timezone);
  if (r.type === "MANUAL_LOG" && local.punchTime) {
    return {
      main: `${formatDate(local.punchTime.slice(0, 10), true)}, ${formatClock(local.punchTime.slice(11))}`,
      sub: PUNCH_STATE_LABEL[r.punchState ?? "UNKNOWN"],
    };
  }
  if (isWholeDayRequest(r.type) && local.startDate && local.endDate) {
    const days = daysBetween(local.startDate, local.endDate) + 1;
    const kind = r.type === "SHIFT_CHANGE" ? (r.shiftName ?? "Deleted shift") : r.leaveType ? leaveTypeLabel(r.leaveType) : null;
    return {
      main: days === 1 ? formatDate(local.startDate, true) : `${formatDate(local.startDate)} to ${formatDate(local.endDate, true)}`,
      sub: `${kind ? `${kind}, ` : ""}${days} ${days === 1 ? "day" : "days"}`,
    };
  }
  if (local.startAt && local.endAt) {
    const from = local.startAt.slice(0, 10);
    const to = local.endAt.slice(0, 10);
    const start = formatClock(local.startAt.slice(11));
    const end = formatClock(local.endAt.slice(11));
    return {
      main: from === to ? `${formatDate(from, true)}, ${start} to ${end}` : `${formatDate(from)} ${start} to ${formatDate(to, true)} ${end}`,
      sub: minutesText(Math.round((Date.parse(r.endAt!) - Date.parse(r.startAt!)) / 60_000)),
    };
  }
  return { main: "-", sub: "" };
}
