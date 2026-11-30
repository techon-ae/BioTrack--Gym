import { REPORT_STATUS_LABEL, STATUS_LETTER, type ReportColumn, type ReportCell, type ReportDatePreset, type ReportDayStatus } from "@biometric/shared";
import { DAY_COLORS } from "@/components/Calendar";
import { addDays, addMonths, formatClock, formatDate, minutesText, monthEnd, monthStart, today, weekdayOf } from "./format";

export const PRESET_LABEL: Record<ReportDatePreset | "custom", string> = {
  today: "Today",
  yesterday: "Yesterday",
  week: "Last 7 days",
  this_week: "This week",
  last_week: "Last week",
  month: "This month",
  last_month: "Last month",
  custom: "Custom",
};

/** The dates behind a quick choice. Weeks start on Monday, as in the weekly reports. */
export function presetRange(preset: ReportDatePreset): { from: string; to: string } {
  const now = today();
  const monday = addDays(now, -((weekdayOf(now) + 6) % 7));
  switch (preset) {
    case "today":
      return { from: now, to: now };
    case "yesterday":
      return { from: addDays(now, -1), to: addDays(now, -1) };
    case "week":
      return { from: addDays(now, -6), to: now };
    case "this_week":
      return { from: monday, to: now };
    case "last_week":
      return { from: addDays(monday, -7), to: addDays(monday, -1) };
    case "month":
      return { from: monthStart(now), to: now };
    case "last_month":
      return { from: addMonths(now, -1), to: monthEnd(addMonths(now, -1)) };
  }
}

/** A report cell as shown on the phone. Empty text for no value. */
export function cellDisplay(column: ReportColumn, value: ReportCell | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  const text = String(value);
  switch (column.type) {
    case "minutes":
      return typeof value === "number" ? minutesText(value) : text;
    case "status":
      return REPORT_STATUS_LABEL[value as ReportDayStatus] ?? text;
    case "date":
      return /^\d{4}-\d{2}-\d{2}$/.test(text) ? formatDate(text) : text;
    case "time":
      return formatClock(text);
    case "datetime":
      // "YYYY-MM-DD HH:mm", already in branch time.
      return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(text) ? `${formatDate(text.slice(0, 10))}, ${formatClock(text.slice(11, 16))}` : text;
    default:
      return text;
  }
}

/** A day box of a monthly register: the server sends a status letter or "09:02-17:30". */
export function gridDay(value: ReportCell | undefined): { text: string; bg: string; fg: string; times: boolean } {
  const text = value === null || value === undefined ? "" : String(value);
  const status = (Object.keys(STATUS_LETTER) as ReportDayStatus[]).find((s) => STATUS_LETTER[s] === text);
  const tone = status ? DAY_COLORS[status === "AT_WORK" ? "PRESENT" : status] : null;
  const times = !status && text.includes(":");
  return { text, bg: tone?.bg ?? (times ? DAY_COLORS.PRESENT.bg : "transparent"), fg: tone?.fg ?? (times ? DAY_COLORS.PRESENT.fg : "#9ca3af"), times };
}
