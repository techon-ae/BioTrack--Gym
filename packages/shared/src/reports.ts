/**
 * Reports. Every report is a question asked of tables that already exist; no report has a table of
 * its own. This file is the catalogue the API runs and the web lists, plus the pure helpers for
 * showing a cell and writing a CSV file. BioTrack Gym starts with the punch log; the gym reports
 * (subscriptions, billing, person log and the rest) are added here.
 */
import { formatMinutes } from "./dates.ts";

/** Report categories, by what they are for. */
export type ReportGroup = "accounts" | "punches" | "inventory";

export const REPORT_GROUPS: { key: ReportGroup; label: string; description: string }[] = [
  { key: "accounts", label: "Daily and billing", description: "Day by day takings, bills and what people owe." },
  { key: "punches", label: "Punch logs", description: "Raw punches from the machines." },
  { key: "inventory", label: "Shop and stock", description: "What the shop sold." },
];

/** Category addresses from before the regrouping, still accepted. */
export const OLD_REPORT_GROUP: Record<string, ReportGroup> = {
  transactional: "punches",
};

/** The reports the reports home offers first. */
export const MOST_USED_REPORTS = ["daily", "billing", "person_balance", "transaction"] as const;

export type ReportColumnType = "text" | "date" | "time" | "datetime" | "minutes" | "number" | "money" | "status";

/** Columns shown as numbers: right-aligned, stored as numbers in Excel. */
export const isNumericColumn = (c: ReportColumn) => c.type === "number" || c.type === "minutes" || c.type === "money";

export interface ReportColumn {
  key: string;
  label: string;
  type: ReportColumnType;
}

export type ReportCell = string | number | null;
export type ReportRow = Record<string, ReportCell>;

export const REPORT_KINDS = ["daily", "billing", "person_balance", "transaction", "product_sales", "sales"] as const;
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
export type ReportFilterKey = "search" | "department" | "group" | "member";

/** Dates for business reports: a whole month by default. */
const SALES_DATES: ReportDatePreset[] = ["month", "last_month", "today", "week"];

const PEOPLE_FILTERS: ReportFilterKey[] = ["search", "department", "group"];

const PUNCH_DATES: ReportDatePreset[] = ["today", "yesterday", "week"];

/** The quick date choices a report offers (none for a month report). */
export const reportDates = (def: ReportDefinition): ReportDatePreset[] => (def.period === "month" ? [] : (def.dates ?? PUNCH_DATES));

/** The "who" filters a report offers. */
export const reportFilters = (def: ReportDefinition): ReportFilterKey[] => def.filters ?? PEOPLE_FILTERS;

/** A report about one person: it shows nothing until a member is picked. */
export const needsMember = (def: ReportDefinition): boolean => reportFilters(def).includes("member");

const col = (key: string, label: string, type: ReportColumnType = "text"): ReportColumn => ({ key, label, type });

/** Every report, in the order the reports home lists them. The `kind` keys never change. */
export const REPORT_DEFINITIONS: ReportDefinition[] = [
  {
    kind: "daily",
    group: "accounts",
    label: "Daily",
    description: "One line per day: memberships sold, shop sales, purchases, money received and check-ins.",
    period: "range",
    dates: SALES_DATES,
    filters: [],
    columns: [
      col("date", "Date", "date"),
      col("memberships", "Memberships sold", "number"),
      col("membership_sales", "Membership sales", "money"),
      col("shop_sales", "Shop sales", "money"),
      col("total_sales", "Total sales", "money"),
      col("purchases", "Purchases", "money"),
      col("received", "Money received", "money"),
      col("check_ins", "Check-ins", "number"),
    ],
  },
  {
    kind: "billing",
    group: "accounts",
    label: "Billing",
    description: "Every membership and shop bill: total, paid and what is still owed.",
    period: "range",
    dates: SALES_DATES,
    filters: ["search"],
    columns: [
      col("date", "Date", "date"),
      col("number", "Invoice"),
      col("type", "Type"),
      col("customer", "Customer"),
      col("code", "Code"),
      col("branch", "Branch"),
      col("total", "Total", "money"),
      col("paid", "Paid", "money"),
      col("balance", "Balance", "money"),
      col("status", "Status"),
    ],
  },
  {
    kind: "person_balance",
    group: "accounts",
    label: "Person balance",
    description: "What each member was billed in the dates, what they paid and what they still owe.",
    period: "range",
    dates: SALES_DATES,
    columns: [
      col("code", "Code"),
      col("member", "Member"),
      col("branch", "Branch"),
      col("bills", "Bills", "number"),
      col("memberships", "Memberships", "money"),
      col("shop", "Shop", "money"),
      col("billed", "Billed", "money"),
      col("paid", "Paid", "money"),
      col("balance", "Balance", "money"),
    ],
  },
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
      col("member", "Member"),
      col("branch", "Branch"),
      col("department", "Department"),
      col("device", "Device"),
      col("pin", "User ID"),
      col("state", "State"),
      col("source", "Source"),
    ],
  },
  {
    kind: "sales",
    group: "inventory",
    label: "Sales",
    description: "Every shop sale: customer, discount, tax, total, paid and what is still owed.",
    period: "range",
    dates: SALES_DATES,
    filters: ["search"],
    columns: [
      col("date", "Date", "date"),
      col("number", "Invoice"),
      col("customer", "Customer"),
      col("branch", "Branch"),
      col("items", "Items", "number"),
      col("subtotal", "Subtotal", "money"),
      col("discount", "Discount", "money"),
      col("tax", "Tax", "money"),
      col("total", "Total", "money"),
      col("paid", "Paid", "money"),
      col("balance", "Balance", "money"),
      col("status", "Status"),
    ],
  },
  {
    kind: "product_sales",
    group: "inventory",
    label: "Product sales",
    description: "What each product sold: quantity, sales, discount and tax. Best sellers first.",
    period: "range",
    dates: SALES_DATES,
    filters: ["search"],
    columns: [
      col("product", "Product"),
      col("sku", "SKU"),
      col("category", "Group"),
      col("sold", "Qty sold", "number"),
      col("invoices", "Invoices", "number"),
      col("gross", "Gross sales", "money"),
      col("discount", "Discount", "money"),
      col("revenue", "Revenue", "money"),
      col("tax", "Tax", "money"),
      col("total", "Total", "money"),
    ],
  },
];

export const reportDefinition = (kind: string): ReportDefinition | undefined =>
  REPORT_DEFINITIONS.find((d) => d.kind === kind);

/** The longest span a report reads, so a request stays small and fast. */
export const MAX_REPORT_RANGE_DAYS = 93;

/** Rows in one CSV file; a bigger report is cut and the file says so. */
export const MAX_REPORT_EXPORT_ROWS = 50_000;

/** People the member picker lists at once; the picker says "type to narrow" when it is reached. */
export const REPORT_MEMBER_OPTIONS_LIMIT = 50;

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
    case "money":
      return Number(value).toFixed(2);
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
