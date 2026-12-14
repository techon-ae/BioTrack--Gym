/**
 * Reports. Every report is a question asked of tables that already exist; no report has a table of
 * its own. This file is the catalogue the API runs and the web lists, plus the pure helpers for
 * showing a cell and writing a CSV file. BioTrack Gym starts with the punch log; the gym reports
 * (subscriptions, billing, person log and the rest) are added here.
 */
import { formatMinutes } from "./dates.ts";

/** Report categories, by what they are for. */
export type ReportGroup = "punches";

export const REPORT_GROUPS: { key: ReportGroup; label: string; description: string }[] = [
  { key: "punches", label: "Punch logs", description: "Raw punches from the machines." },
];

/** Category addresses from before the regrouping, still accepted. */
export const OLD_REPORT_GROUP: Record<string, ReportGroup> = {
  transactional: "punches",
};

/** The reports the reports home offers first. */
export const MOST_USED_REPORTS = ["transaction"] as const;

export type ReportColumnType = "text" | "date" | "time" | "datetime" | "minutes" | "number" | "status";

export interface ReportColumn {
  key: string;
  label: string;
  type: ReportColumnType;
}

export type ReportCell = string | number | null;
export type ReportRow = Record<string, ReportCell>;

export const REPORT_KINDS = ["transaction"] as const;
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
  /** The columns of the report. */
  columns: ReportColumn[];
}

/** Quick date choices. "week" is the last 7 days; weeks start on Monday, as in the weekly reports. */
export type ReportDatePreset = "today" | "yesterday" | "week" | "this_week" | "last_week" | "month" | "last_month";

/** The filters that narrow down who a report covers. */
export type ReportFilterKey = "search" | "department" | "group" | "employee";

const PEOPLE_FILTERS: ReportFilterKey[] = ["search", "department", "group"];

const PUNCH_DATES: ReportDatePreset[] = ["today", "yesterday", "week"];

/** The quick date choices a report offers (none for a month report). */
export const reportDates = (def: ReportDefinition): ReportDatePreset[] => (def.period === "month" ? [] : (def.dates ?? PUNCH_DATES));

/** The "who" filters a report offers. */
export const reportFilters = (def: ReportDefinition): ReportFilterKey[] => def.filters ?? PEOPLE_FILTERS;

/** A report about one person: it shows nothing until an employee is picked. */
export const needsEmployee = (def: ReportDefinition): boolean => reportFilters(def).includes("employee");

const col = (key: string, label: string, type: ReportColumnType = "text"): ReportColumn => ({ key, label, type });

/** Every report, in the order the reports home lists them. The `kind` keys never change. */
export const REPORT_DEFINITIONS: ReportDefinition[] = [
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
];

export const reportDefinition = (kind: string): ReportDefinition | undefined =>
  REPORT_DEFINITIONS.find((d) => d.kind === kind);

/** The longest span a report reads, so a request stays small and fast. */
export const MAX_REPORT_RANGE_DAYS = 93;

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

export function columnsFor(def: ReportDefinition): ReportColumn[] {
  return def.columns;
}

const nextDate = (date: string): string => {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
};

/** Every date from `from` to `to`, both included. */
export function datesIn(from: string, to: string): string[] {
  const out: string[] = [];
  for (let date = from; date <= to; date = nextDate(date)) out.push(date);
  return out;
}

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
