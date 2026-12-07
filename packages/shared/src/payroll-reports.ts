// Salary reports (after ZKBio Time's Salary Structure, Increase Items, Deduction Items, Salary
// Details and Att Param reports). Pure: the API reads finalised run lines and these turn them into
// columns and rows, so the screen and the files agree (tests in payroll-reports.test.ts).
// Figures come only from finalised months: nothing is calculated again.

import type { ReportColumn, ReportRow } from "./reports.ts";
import type { PayDetails } from "./payroll-run.ts";

export const PAYROLL_REPORT_KINDS = ["structure", "increases", "deductions", "details", "attendance"] as const;
export type PayrollReportKind = (typeof PAYROLL_REPORT_KINDS)[number];

export const PAYROLL_REPORTS: Record<PayrollReportKind, { label: string; description: string }> = {
  structure: { label: "Salary structure", description: "Each person's monthly salary and the formulas that applied." },
  increases: { label: "Increases", description: "Every amount added to pay: formulas, extras, advances, reimbursements and loans." },
  deductions: { label: "Deductions", description: "Every amount taken from pay: formulas, extras, advances taken back and loan instalments." },
  details: { label: "Salary details", description: "Basic, additions, deductions and net pay per person and month." },
  attendance: { label: "Attendance inputs", description: "The attendance figures each salary was worked out from." },
};

/** At most a year of months in one report. */
export const MAX_PAYROLL_REPORT_MONTHS = 12;

/** One finalised run line, as the API reads it. */
export interface PayrollReportLine {
  month: string;
  code: string;
  name: string;
  departmentName: string | null;
  branchName: string | null;
  basic: string;
  additions: string;
  deductions: string;
  net: string;
  details: PayDetails;
}

const col = (key: string, label: string, type: ReportColumn["type"] = "text"): ReportColumn => ({ key, label, type });
const PERSON = [col("month", "Month"), col("code", "Employee ID"), col("name", "Name"), col("department", "Department")];
const money = (amount: string | null) => (amount === null ? null : Number(amount));

const ONE_OFF_LABEL: Record<string, string> = {
  EXTRA: "Extra",
  ADVANCE: "Salary advance",
  ADVANCE_BACK: "Advance taken back",
  REIMBURSEMENT: "Reimbursement",
  LOAN: "Loan paid out",
  LOAN_INSTALMENT: "Loan instalment",
};
const FORMULA_LABEL: Record<string, string> = {
  OVERTIME: "Overtime formula",
  EXCEPTION: "Exception formula",
  LEAVE: "Leave formula",
  INCREASE: "Increase formula",
  DEDUCTION: "Deduction formula",
};

const personOf = (l: PayrollReportLine): ReportRow => ({ month: l.month, code: l.code, name: l.name, department: l.departmentName });

/** Every add or take-away line of one run line, formulas first. */
function itemsOf(l: PayrollReportLine, effect: "ADD" | "SUBTRACT"): ReportRow[] {
  const rows: ReportRow[] = [];
  for (const f of l.details.lines) {
    if (f.effect === effect && f.amount !== null) rows.push({ ...personOf(l), item: f.name, source: FORMULA_LABEL[f.kind] ?? f.kind, amount: money(f.amount) });
  }
  for (const x of l.details.extras ?? []) {
    if (x.effect === effect) rows.push({ ...personOf(l), item: x.name, source: ONE_OFF_LABEL[x.source] ?? x.source, amount: money(x.amount) });
  }
  return rows;
}

const ATTENDANCE_FIGURES: [string, string][] = [
  ["payable_days", "Payable days"],
  ["present_days", "Present"],
  ["half_days", "Half days"],
  ["absent_days", "Absent"],
  ["unpaid_leave_days", "Unpaid leave"],
  ["holiday_days", "Holidays"],
  ["weekend_days", "Weekends"],
  ["working_days", "Working days"],
  ["worked_hours", "Worked hours"],
  ["late_hours", "Late hours"],
  ["early_hours", "Early hours"],
  ["overtime_hours", "Overtime hours"],
];

/** The columns and rows of one salary report. */
export function payrollReport(kind: PayrollReportKind, lines: readonly PayrollReportLine[]): { columns: ReportColumn[]; rows: ReportRow[] } {
  switch (kind) {
    case "structure":
      return {
        columns: [...PERSON, col("branch", "Branch"), col("salary", "Monthly salary", "number"), col("formulas", "Formulas")],
        rows: lines.map((l) => ({
          ...personOf(l),
          branch: l.branchName,
          salary: money(l.details.monthlySalary),
          formulas: l.details.lines.map((f) => f.name).join(", ") || null,
        })),
      };
    case "increases":
    case "deductions":
      return {
        columns: [...PERSON, col("item", "Item"), col("source", "From"), col("amount", "Amount", "number")],
        rows: lines.flatMap((l) => itemsOf(l, kind === "increases" ? "ADD" : "SUBTRACT")),
      };
    case "details":
      return {
        columns: [...PERSON, col("branch", "Branch"), col("basic", "Basic", "number"), col("additions", "Additions", "number"), col("deductions", "Deductions", "number"), col("net", "Net pay", "number")],
        rows: lines.map((l) => ({ ...personOf(l), branch: l.branchName, basic: money(l.basic), additions: money(l.additions), deductions: money(l.deductions), net: money(l.net) })),
      };
    case "attendance":
      return {
        columns: [...PERSON, ...ATTENDANCE_FIGURES.map(([key, label]) => col(key, label, "number")), col("net", "Net pay", "number")],
        rows: lines.map((l) => ({
          ...personOf(l),
          ...Object.fromEntries(ATTENDANCE_FIGURES.map(([key]) => [key, l.details.figures[key] ?? null])),
          net: money(l.net),
        })),
      };
  }
}

/** Null when the range is two YYYY-MM months, in order, at most a year apart. */
export function payrollReportRangeProblem(from: string, to: string): string | null {
  const ok = (m: string) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(m);
  if (!ok(from) || !ok(to)) return "Choose the months.";
  if (from > to) return "The first month must not be after the last.";
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm) + 1 > MAX_PAYROLL_REPORT_MONTHS ? `Choose at most ${MAX_PAYROLL_REPORT_MONTHS} months.` : null;
}

export interface PayrollReportPage {
  kind: PayrollReportKind;
  columns: ReportColumn[];
  rows: ReportRow[];
  total: number;
  page: number;
  pageSize: number;
  currency: string;
  /** Months in the range that are finalised (only those are shown). */
  months: string[];
}

/** A finalised month the signed-in employee was paid in. */
export interface MyPayslip {
  runId: string;
  month: string;
  currency: string;
  net: string;
}
