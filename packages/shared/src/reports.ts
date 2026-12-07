/**
 * Reports (Module 14). Every report is a question asked of tables that already exist
 * (punches, daily attendance, requests, employees, groups); no report has a table of its own.
 * This file is the catalogue the API runs and the web lists, plus the pure helpers for
 * showing a cell and writing a CSV file.
 */
import type { DayStatus } from "./enums.ts";
import { DAY_STATUS_LABEL, MAX_ATTENDANCE_RANGE_DAYS, formatMinutes } from "./attendance.ts";

/** Report categories, by what they are for, most used first. */
export type ReportGroup = "attendance" | "registers" | "summary" | "hours" | "punches";

export const REPORT_GROUPS: { key: ReportGroup; label: string; description: string }[] = [
  { key: "attendance", label: "Attendance", description: "One line per person per day." },
  { key: "registers", label: "Monthly registers", description: "One month per person." },
  { key: "summary", label: "Summaries and payroll", description: "Totals over the chosen dates." },
  { key: "hours", label: "Hours and overtime", description: "Worked time and overtime." },
  { key: "punches", label: "Punch logs", description: "Raw punches from machines and the app." },
];

/** Category addresses from before the regrouping (/reports/daily and so on), still accepted. */
export const OLD_REPORT_GROUP: Record<string, ReportGroup> = {
  transactional: "punches",
  daily: "attendance",
  weekly: "hours",
  monthly: "registers",
};

/** The reports the reports home offers first. */
export const MOST_USED_REPORTS = ["daily_time_card", "daily_absent", "missing_punch", "monthly_status", "summary_employee"] as const;

/** What a cell holds, which decides how it is shown and written to a file. */
export type ReportColumnType = "text" | "date" | "time" | "datetime" | "minutes" | "number" | "status";

export interface ReportColumn {
  key: string;
  label: string;
  type: ReportColumnType;
}

export type ReportCell = string | number | null;
export type ReportRow = Record<string, ReportCell>;

export const REPORT_KINDS = [
  "transaction",
  "time_card",
  "first_last",
  "first_in_last_out",
  "daily_time_card",
  "employee_history",
  "daily_worked_hours",
  "daily_overtime",
  "daily_leave",
  "daily_exceptions",
  "daily_late_in",
  "daily_early_out",
  "daily_absent",
  "daily_paired_punch",
  "missing_punch",
  "weekly_worked_hours",
  "weekly_overtime",
  "monthly_status",
  "monthly_check_in_out",
  "monthly_worked_hours",
  "monthly_overtime",
  "monthly_absences",
  "summary_employee",
  "summary_payroll",
  "summary_department",
  "summary_group",
  "summary_leave_balance",
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export interface ReportDefinition {
  kind: ReportKind;
  group: ReportGroup;
  label: string;
  description: string;
  /** "month": the dates are one calendar month, picked as a month. */
  period: "range" | "month";
  /**
   * Quick date choices for a range report, the first being the one it opens on ("Custom" is always
   * offered too). A month report has none: it picks a month.
   */
  dates?: ReportDatePreset[];
  /** Which "who" filters fit the report. Left out: name or code, department and group. */
  filters?: ReportFilterKey[];
  /** The columns before the day columns (monthly grids) or all of them. */
  columns: ReportColumn[];
  /** One column per day of the month is added after `columns`. */
  grid?: "status" | "times";
}

/** Quick date choices. "week" is the last 7 days; weeks start on Monday, as in the weekly reports. */
export type ReportDatePreset = "today" | "yesterday" | "week" | "this_week" | "last_week" | "month" | "last_month";

/** The filters that narrow down who a report covers. */
export type ReportFilterKey = "search" | "department" | "group" | "employee";

const PEOPLE_FILTERS: ReportFilterKey[] = ["search", "department", "group"];

/** Date choices by kind of report. */
const DAY_DATES: ReportDatePreset[] = ["today", "yesterday", "week", "month"];
const PAST_DAY_DATES: ReportDatePreset[] = ["yesterday", "week", "month", "last_month"];
const WEEK_DATES: ReportDatePreset[] = ["this_week", "last_week", "month", "last_month"];
const PUNCH_DATES: ReportDatePreset[] = ["today", "yesterday", "week"];
const TOTAL_DATES: ReportDatePreset[] = ["month", "last_month", "this_week", "last_week"];

/** The quick date choices a report offers (none for a month report). */
export const reportDates = (def: ReportDefinition): ReportDatePreset[] => (def.period === "month" ? [] : (def.dates ?? DAY_DATES));

/** The "who" filters a report offers. */
export const reportFilters = (def: ReportDefinition): ReportFilterKey[] => def.filters ?? PEOPLE_FILTERS;

/** A report about one person: it shows nothing until an employee is picked. */
export const needsEmployee = (def: ReportDefinition): boolean => reportFilters(def).includes("employee");

const col = (key: string, label: string, type: ReportColumnType = "text"): ReportColumn => ({ key, label, type });

const PERSON = [col("code", "Code"), col("employee", "Employee"), col("branch", "Branch"), col("department", "Department")];
const DAY_PERSON = [col("date", "Date", "date"), ...PERSON];
const WEEK_PERSON = [col("week", "Week starting", "date"), ...PERSON];
const MONTH_PERSON = [col("month", "Month"), ...PERSON];
const SUMMARY_COUNTS = [
  col("present", "Present", "number"),
  col("halfDays", "Half days", "number"),
  col("absent", "Absent", "number"),
  col("leave", "Leave", "number"),
  col("incomplete", "Incomplete", "number"),
  col("lateDays", "Late days", "number"),
  col("lateMinutes", "Late time", "minutes"),
  col("earlyDays", "Early out days", "number"),
  col("earlyMinutes", "Early out time", "minutes"),
  col("worked", "Worked", "minutes"),
  col("overtime", "Overtime", "minutes"),
];

/**
 * Every report, in the order the reports home lists them: within each group, the ones HR uses
 * most come first. The `kind` keys never change (they are in addresses, favorites and history).
 */
export const REPORT_DEFINITIONS: ReportDefinition[] = [
  // Attendance: the daily questions.
  {
    kind: "daily_time_card",
    group: "attendance",
    label: "Total time card",
    description: "Each day with in, out, hours, late, early and overtime.",
    period: "range",
    columns: [
      ...DAY_PERSON,
      col("status", "Status", "status"),
      col("firstIn", "In", "time"),
      col("lastOut", "Out", "time"),
      col("worked", "Worked", "minutes"),
      col("breaks", "Break", "minutes"),
      col("late", "Late", "minutes"),
      col("early", "Early out", "minutes"),
      col("overtime", "Overtime", "minutes"),
    ],
  },
  {
    kind: "employee_history",
    group: "attendance",
    label: "Employee history",
    description: "One employee's month as a calendar, with their totals.",
    period: "month",
    filters: ["employee"],
    columns: [
      col("date", "Date", "date"),
      col("status", "Status", "status"),
      col("shift", "Shift"),
      col("firstIn", "In", "time"),
      col("lastOut", "Out", "time"),
      col("worked", "Worked", "minutes"),
      col("breaks", "Break", "minutes"),
      col("late", "Late", "minutes"),
      col("early", "Early out", "minutes"),
      col("overtime", "Overtime", "minutes"),
    ],
  },
  {
    kind: "daily_exceptions",
    group: "attendance",
    label: "All exceptions",
    description: "Every day that needs a look: absent, half day, late, early out or no check-out.",
    period: "range",
    columns: [
      ...DAY_PERSON,
      col("problem", "What happened"),
      col("firstIn", "In", "time"),
      col("lastOut", "Out", "time"),
      col("late", "Late", "minutes"),
      col("early", "Early out", "minutes"),
      col("status", "Counted as", "status"),
    ],
  },
  {
    kind: "daily_absent",
    group: "attendance",
    label: "Absent and not in yet",
    description: "Days someone was absent. Today also shows who has not punched yet.",
    period: "range",
    columns: [...DAY_PERSON, col("status", "Status", "status")],
  },
  {
    kind: "daily_late_in",
    group: "attendance",
    label: "Late in",
    description: "Days someone came in late.",
    period: "range",
    columns: [...DAY_PERSON, col("firstIn", "In", "time"), col("late", "Late by", "minutes")],
  },
  {
    kind: "missing_punch",
    group: "attendance",
    label: "Missing punch",
    description: "Finished days with a check-in but no check-out.",
    period: "range",
    dates: PAST_DAY_DATES,
    columns: [
      ...DAY_PERSON,
      col("firstIn", "In", "time"),
      col("status", "Counted as", "status"),
    ],
  },
  {
    kind: "daily_early_out",
    group: "attendance",
    label: "Early out",
    description: "Days someone left early.",
    period: "range",
    columns: [...DAY_PERSON, col("lastOut", "Out", "time"), col("early", "Early by", "minutes")],
  },
  {
    kind: "daily_leave",
    group: "attendance",
    label: "On leave",
    description: "Days on approved leave.",
    period: "range",
    columns: [...DAY_PERSON, col("leaveFrom", "Leave from", "date"), col("leaveTo", "Leave to", "date"), col("reason", "Reason")],
  },

  // Monthly registers: one month per person on one page.
  {
    kind: "monthly_status",
    group: "registers",
    label: "Monthly status",
    description: "Status of each person for each day of the month. The key below explains the letters.",
    period: "month",
    columns: [...PERSON.slice(0, 2), col("department", "Department")],
    grid: "status",
  },
  {
    kind: "monthly_check_in_out",
    group: "registers",
    label: "Monthly check in and out",
    description: "First in and last out of each day in the month.",
    period: "month",
    columns: [...PERSON.slice(0, 2), col("department", "Department")],
    grid: "times",
  },
  {
    kind: "monthly_absences",
    group: "registers",
    label: "Monthly absences",
    description: "Absent days in the month, and which days.",
    period: "month",
    columns: [...MONTH_PERSON, col("absent", "Absent days", "number"), col("dates", "Dates")],
  },

  // Summaries and payroll: totals over the dates.
  {
    kind: "summary_employee",
    group: "summary",
    label: "Employee attendance",
    description: "Attendance and overtime totals for each person.",
    period: "range",
    dates: TOTAL_DATES,
    columns: [...PERSON, ...SUMMARY_COUNTS],
  },
  {
    kind: "summary_payroll",
    group: "summary",
    label: "Payroll attendance",
    description:
      "Month totals per person with payable days. Incomplete days and unpaid leave are not paid. Late and early time is to deduct only on present days.",
    period: "month",
    columns: [
      ...PERSON,
      col("present", "Present", "number"),
      col("halfDays", "Half days", "number"),
      col("leave", "Leave", "number"),
      col("unpaidLeave", "Unpaid leave", "number"),
      col("holidays", "Holidays", "number"),
      col("weekends", "Weekends", "number"),
      col("absent", "Absent", "number"),
      col("incomplete", "Incomplete", "number"),
      col("payable", "Payable days", "number"),
      col("scheduled", "Required time", "minutes"),
      col("lateMinutes", "Late time", "minutes"),
      col("earlyMinutes", "Early out time", "minutes"),
      col("lateDeduct", "Late to deduct", "minutes"),
      col("earlyDeduct", "Early out to deduct", "minutes"),
      col("worked", "Worked", "minutes"),
      col("overtime", "Overtime", "minutes"),
      col("otLevel1", "OT level 1", "minutes"), col("otLevel2", "OT level 2", "minutes"), col("otLevel3", "OT level 3", "minutes"),
      col("weeklyExtra", "Weekly overtime", "minutes"),
      col("overtimePaid", "Overtime at pay rates", "minutes"),
    ],
  },
  {
    kind: "summary_department",
    group: "summary",
    label: "Department attendance",
    description: "Attendance and overtime totals for each department.",
    period: "range",
    dates: TOTAL_DATES,
    filters: ["department"],
    columns: [col("branch", "Branch"), col("department", "Department"), col("people", "People", "number"), ...SUMMARY_COUNTS],
  },
  {
    kind: "summary_group",
    group: "summary",
    label: "Group attendance",
    description: "Attendance and overtime totals for each employee group.",
    period: "range",
    dates: TOTAL_DATES,
    filters: ["group"],
    columns: [col("group", "Group"), col("people", "People", "number"), ...SUMMARY_COUNTS],
  },
  {
    kind: "summary_leave_balance",
    group: "summary",
    label: "Leave taken and pending",
    description: "Leave days taken and waiting for approval.",
    period: "range",
    dates: TOTAL_DATES,
    columns: [...PERSON, col("taken", "Days taken", "number"), col("waiting", "Days waiting", "number")],
  },

  // Hours and overtime: per day, week and month.
  {
    kind: "daily_worked_hours",
    group: "hours",
    label: "Worked hours per day",
    description: "Days with time worked, and the break taken.",
    period: "range",
    columns: [...DAY_PERSON, col("firstIn", "In", "time"), col("lastOut", "Out", "time"), col("worked", "Worked", "minutes"), col("breaks", "Break", "minutes")],
  },
  {
    kind: "weekly_worked_hours",
    group: "hours",
    label: "Worked hours per week",
    description: "Hours worked each week.",
    period: "range",
    dates: WEEK_DATES,
    columns: [...WEEK_PERSON, col("days", "Days worked", "number"), col("worked", "Worked", "minutes"), col("breaks", "Break", "minutes")],
  },
  {
    kind: "monthly_worked_hours",
    group: "hours",
    label: "Worked hours per month",
    description: "Hours worked in the month.",
    period: "month",
    columns: [...MONTH_PERSON, col("days", "Days worked", "number"), col("worked", "Worked", "minutes"), col("breaks", "Break", "minutes")],
  },
  {
    kind: "daily_overtime",
    group: "hours",
    label: "Overtime per day",
    description: "Days with overtime, split into the rule set's overtime levels.",
    period: "range",
    columns: [...DAY_PERSON, col("worked", "Worked", "minutes"), col("overtime", "Overtime", "minutes"), col("otLevel1", "OT level 1", "minutes"), col("otLevel2", "OT level 2", "minutes"), col("otLevel3", "OT level 3", "minutes")],
  },
  {
    kind: "weekly_overtime",
    group: "hours",
    label: "Overtime per week",
    description: "Daily overtime each week, weekly overtime (time beyond the rule set's weekly hours), and the part not already counted daily.",
    period: "range",
    dates: WEEK_DATES,
    columns: [
      ...WEEK_PERSON,
      col("days", "Days with overtime", "number"),
      col("overtime", "Daily overtime", "minutes"),
      col("worked", "Worked", "minutes"),
      col("weeklyOvertime", "Weekly overtime", "minutes"),
      col("weeklyExtra", "Beyond daily overtime", "minutes"),
      col("weeklyPaid", "Weekly at pay rates", "minutes"),
    ],
  },
  {
    kind: "monthly_overtime",
    group: "hours",
    label: "Overtime per month",
    description: "Overtime in the month.",
    period: "month",
    columns: [...MONTH_PERSON, col("days", "Days with overtime", "number"), col("overtime", "Overtime", "minutes")],
  },

  // Punch logs: raw punches, as the machines and the app sent them.
  {
    kind: "transaction",
    group: "punches",
    label: "Transaction",
    description: "Every punch, including ones with an unknown User ID.",
    period: "range",
    dates: PUNCH_DATES,
    columns: [
      col("time", "Time", "datetime"),
      col("code", "Code"),
      col("employee", "Employee"),
      col("branch", "Branch"),
      col("department", "Department"),
      col("device", "Device"),
      col("pin", "User ID"),
      col("state", "State"),
      col("source", "Source"),
    ],
  },
  {
    kind: "time_card",
    group: "punches",
    label: "Punch times",
    description: "Each person's punch times for the day, as recorded.",
    period: "range",
    dates: PUNCH_DATES,
    columns: [...DAY_PERSON, col("count", "Punches", "number"), col("times", "Punch times")],
  },
  {
    kind: "daily_paired_punch",
    group: "punches",
    label: "Paired punch",
    description: "Each check-in with its next check-out. No check-out shows as open.",
    period: "range",
    dates: PUNCH_DATES,
    columns: [
      ...DAY_PERSON,
      col("checkIn", "Check-in", "datetime"),
      col("checkOut", "Check-out", "datetime"),
      col("minutes", "Time", "minutes"),
      col("result", "Result"),
    ],
  },
  {
    kind: "first_in_last_out",
    group: "punches",
    label: "First in, last out",
    description: "First check-in and last check-out of each day, from raw punches.",
    period: "range",
    dates: PUNCH_DATES,
    columns: [...DAY_PERSON, col("firstIn", "First in", "time"), col("lastOut", "Last out", "time"), col("span", "Time between", "minutes")],
  },
  {
    kind: "first_last",
    group: "punches",
    label: "First and last",
    description: "First and last punch of each day.",
    period: "range",
    dates: PUNCH_DATES,
    columns: [...DAY_PERSON, col("first", "First punch", "time"), col("last", "Last punch", "time"), col("count", "Punches", "number")],
  },
];

export const reportDefinition = (kind: string): ReportDefinition | undefined =>
  REPORT_DEFINITIONS.find((d) => d.kind === kind);

/** The longest span a report reads, so a request stays small and fast. */
export const MAX_REPORT_RANGE_DAYS = MAX_ATTENDANCE_RANGE_DAYS;

/** Rows in one CSV file; a bigger report is cut and the file says so. */
export const MAX_REPORT_EXPORT_ROWS = 50_000;

/** People the employee picker lists at once; the picker says "type to narrow" when it is reached. */
export const REPORT_EMPLOYEE_OPTIONS_LIMIT = 50;

/** Rows in one PDF (about 150 pages); it is built in memory, so it is kept smaller than a CSV or Excel file. */
export const MAX_REPORT_PDF_ROWS = 5_000;

/** One total shown above a one-person report. */
export interface ReportSummaryItem {
  key: string;
  label: string;
  value: number;
  type: "number" | "minutes";
}

export interface ReportResult {
  kind: ReportKind;
  /** Totals for the whole range (not only this page), for reports about one person. */
  summary?: ReportSummaryItem[];
  /** The dates actually used (a monthly report widens them to the whole month). */
  from: string;
  to: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  total: number;
  page: number;
  pageSize: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** First and last day of the calendar month holding `date` ("YYYY-MM-DD"). */
export function monthRange(date: string): { from: string; to: string } {
  const [y, m] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(last)}` };
}

/** One column per day of the month for a grid report. */
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** One column per day of the month, labelled with the date and its weekday: "1 Sun", "2 Mon". */
export function dayColumns(from: string, to: string): ReportColumn[] {
  const year = Number(from.slice(0, 4));
  const month = Number(from.slice(5, 7));
  const first = Number(from.slice(8, 10));
  const last = Number(to.slice(8, 10));
  const out: ReportColumn[] = [];
  for (let d = first; d <= last; d++) {
    out.push(col(`d${d}`, `${d} ${WEEKDAY_SHORT[new Date(Date.UTC(year, month - 1, d)).getUTCDay()]}`));
  }
  return out;
}

export function columnsFor(def: ReportDefinition, from: string, to: string): ReportColumn[] {
  if (!def.grid) return def.columns;
  const extra =
    def.grid === "status" ? [col("present", "Present", "number"), col("absent", "Absent", "number")] : [];
  return [...def.columns, ...dayColumns(from, to), ...extra];
}

/**
 * The status a report shows. Same as the saved day status, plus AT_WORK: today's day for someone who
 * has checked in and not out yet (saved as INCOMPLETE while the day runs), so they are not shown
 * as a missing check-out before their shift has even ended.
 */
export type ReportDayStatus = DayStatus | "AT_WORK";

export const REPORT_STATUS_LABEL: Record<ReportDayStatus, string> = { ...DAY_STATUS_LABEL, AT_WORK: "At work" };

/**
 * What a report shows for a saved day. A running day is not final: "absent so far" is NOT_IN when
 * there is no punch yet and AT_WORK when there is one (too little time worked so far), and an open
 * check-in is AT_WORK.
 */
export function reportDayStatus(status: DayStatus, provisional: boolean, hasPunch = false): ReportDayStatus {
  if (!provisional) return status;
  if (status === "ABSENT") return hasPunch ? "AT_WORK" : "NOT_IN";
  if (status === "INCOMPLETE") return "AT_WORK";
  return status;
}

/**
 * Days of a leave span ("YYYY-MM-DD", end exclusive as leave is stored) that fall inside the report
 * dates and are working days for the person, so pending leave is counted the way taken leave is
 * (weekends and holidays are never leave days).
 */
export function workingDaysIn(
  start: string,
  endExclusive: string,
  from: string,
  to: string,
  isWorking: (date: string) => boolean
): number {
  let count = 0;
  const first = start > from ? start : from;
  for (let date = first; date < endExclusive && date <= to; date = nextDate(date)) {
    if (isWorking(date)) count++;
  }
  return count;
}

const nextDate = (date: string): string => {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
};

/**
 * The only days whose late and early time is deducted from pay. A half, absent, incomplete or unpaid
 * day already loses pay as a day, and a paid leave day is paid in full: counting minutes there too
 * would charge the same time twice.
 */
export const LATENESS_DEDUCTED_STATUS: DayStatus = "PRESENT";

/**
 * Days to pay for in the Payroll attendance report (the SQL there does the same sum). Absent,
 * incomplete, unpaid leave and days with no result (no shift, outside employment) are not payable.
 * `leave` is every leave day; `unpaidLeave` is the part of it that is not paid.
 */
export function payableDays(d: {
  present: number;
  halfDays: number;
  leave: number;
  unpaidLeave: number;
  holidays: number;
  weekends: number;
}): number {
  return d.present + d.halfDays * 0.5 + d.leave - d.unpaidLeave + d.holidays + d.weekends;
}

/** Every date from `from` to `to`, both included. */
export function datesIn(from: string, to: string): string[] {
  const out: string[] = [];
  for (let date = from; date <= to; date = nextDate(date)) out.push(date);
  return out;
}

/** Short letters for the monthly status grid. */
export const STATUS_LETTER: Record<ReportDayStatus, string> = {
  PRESENT: "P",
  ABSENT: "A",
  HALF_DAY: "HD",
  LEAVE: "L",
  HOLIDAY: "H",
  WEEKEND: "W",
  INCOMPLETE: "I",
  NOT_IN: "N",
  AT_WORK: "IN",
};

/** 450 -> "7:30": hours and minutes as a spreadsheet reads them (used in CSV files). */
export function clockMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  return `${Math.floor(m / 60)}:${pad(m % 60)}`;
}

/** The words shown in a cell ("7h 30m"), or "7:30" for a file. Empty for no value. */
export function cellText(column: ReportColumn, value: ReportCell | undefined, style: "words" | "clock" = "words"): string {
  if (value === null || value === undefined || value === "") return "";
  switch (column.type) {
    case "minutes":
      return typeof value === "number" ? (style === "clock" ? clockMinutes(value) : formatMinutes(value)) : String(value);
    case "status":
      return REPORT_STATUS_LABEL[value as ReportDayStatus] ?? String(value);
    default:
      return String(value);
  }
}

/** A text cell that starts like a formula would run as one when opened in a spreadsheet. */
const FORMULA_START = /^[=+\-@\t\r]/;

function csvCell(column: ReportColumn, value: ReportCell | undefined): string {
  let text = cellText(column, value, "clock");
  if (column.type === "text" && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A CSV file (opens in Excel): a header line, then one line per row. */
export function reportToCsv(columns: ReportColumn[], rows: ReportRow[]): string {
  const lines = [columns.map((c) => csvCell({ key: c.key, label: c.label, type: "number" }, c.label)).join(",")];
  for (const row of rows) lines.push(columns.map((c) => csvCell(c, row[c.key])).join(","));
  return lines.join("\r\n") + "\r\n";
}
