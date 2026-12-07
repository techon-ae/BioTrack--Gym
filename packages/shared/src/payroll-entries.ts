// One-off pay (after ZKBio Time's Extra Fund, Salary Advance, Reimbursement and Loan). Pure rules
// shared by the API and the web (tests in payroll-entries.test.ts). Amounts travel as text.
//
// - An extra adds to or takes from one month's pay.
// - A salary advance is paid in its month and taken back whole the next month.
// - A reimbursement is paid in its month (with a receipt).
// - A loan can be paid with its month's salary, then is taken back in instalments from the next
//   month. A skipped month moves the remaining instalments one month later; a closed loan has no
//   instalments from the month it was closed.

import { salaryAmountProblem } from "./payroll.ts";
import type { FormulaEffect } from "./payroll-formulas.ts";

export const PAYROLL_ENTRY_KINDS = ["EXTRA", "ADVANCE", "REIMBURSEMENT"] as const;
export type PayrollEntryKind = (typeof PAYROLL_ENTRY_KINDS)[number];

export const PAYROLL_ENTRY_KIND_LABELS: Record<PayrollEntryKind, string> = {
  EXTRA: "Extra",
  ADVANCE: "Salary advance",
  REIMBURSEMENT: "Reimbursement",
};

export const MAX_ENTRY_NAME_LENGTH = 60;
export const MAX_ENTRY_NOTE_LENGTH = 300;
export const MAX_LOAN_INSTALMENTS = 120;
export const MAX_ENTRY_PAGE_SIZE = 100;

/** Where an extra pay line came from. */
export const PAY_EXTRA_SOURCES = ["EXTRA", "ADVANCE", "ADVANCE_BACK", "REIMBURSEMENT", "LOAN", "LOAN_INSTALMENT"] as const;
export type PayExtraSource = (typeof PAY_EXTRA_SOURCES)[number];

/** One line added to a month's pay that is not a formula. A run line keeps its own copy. */
export interface PayExtraLine {
  source: PayExtraSource;
  /** The entry or loan it came from. */
  refId: string;
  name: string;
  effect: FormulaEffect;
  amount: string;
}

export interface PayrollEntryInput {
  id: string;
  kind: PayrollEntryKind;
  name: string;
  effect: FormulaEffect;
  amount: string;
  /** YYYY-MM. */
  month: string;
}

export interface PayrollLoanInput {
  id: string;
  name: string;
  amount: string;
  /** YYYY-MM: the month the loan was given. Instalments start the month after. */
  loanMonth: string;
  instalments: number;
  instalmentAmount: string;
  payWithSalary: boolean;
  /** YYYY-MM: from this month on there are no instalments. Null: open. */
  closedFrom: string | null;
  /** YYYY-MM months with no instalment. */
  skips: readonly string[];
}

export const isPayrollMonth = (month: string): boolean => /^20\d{2}-(0[1-9]|1[0-2])$/.test(month);

/** The month `n` months after a YYYY-MM month (n may be negative). */
export function addMonths(month: string, n: number): string {
  const [year, number] = month.split("-").map(Number);
  const index = year * 12 + (number - 1) + n;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

const unitsOf = (amount: string, factor: number) => Math.round(Number((Number(amount) * factor).toFixed(6)));
const textOf = (units: number, decimals: number) => (units / 10 ** decimals).toFixed(decimals);

/** The amount split evenly, rounded to the currency's decimals (the last instalment takes the rest). */
export function suggestInstalment(amount: string, instalments: number, decimals: number): string {
  const factor = 10 ** decimals;
  if (instalments < 1) return textOf(unitsOf(amount, factor), decimals);
  return textOf(Math.round(unitsOf(amount, factor) / instalments), decimals);
}

/** Every instalment: its month and amount. Skipped months are passed over; a closed loan stops. */
export function loanSchedule(loan: PayrollLoanInput, decimals: number): { month: string; number: number; amount: string }[] {
  const factor = 10 ** decimals;
  const total = unitsOf(loan.amount, factor);
  const each = unitsOf(loan.instalmentAmount, factor);
  const skips = new Set(loan.skips);
  const out: { month: string; number: number; amount: string }[] = [];
  let month = addMonths(loan.loanMonth, 1);
  let taken = 0;
  for (let number = 1; number <= loan.instalments && taken < total; month = addMonths(month, 1)) {
    if (skips.has(month)) continue;
    if (loan.closedFrom && month >= loan.closedFrom) break;
    const units = number === loan.instalments ? total - taken : Math.min(each, total - taken);
    out.push({ month, number, amount: textOf(units, decimals) });
    taken += units;
    number += 1;
  }
  return out;
}

/** The extra lines of one person's month, in a fixed order. */
export function entryLines(
  month: string,
  entries: readonly PayrollEntryInput[],
  loans: readonly PayrollLoanInput[],
  decimals: number
): PayExtraLine[] {
  const lines: PayExtraLine[] = [];
  const previous = addMonths(month, -1);
  for (const e of entries) {
    if (e.month === month) {
      const effect: FormulaEffect = e.kind === "EXTRA" ? e.effect : "ADD";
      lines.push({ source: e.kind, refId: e.id, name: e.name, effect, amount: e.amount });
    } else if (e.kind === "ADVANCE" && e.month === previous) {
      lines.push({ source: "ADVANCE_BACK", refId: e.id, name: `${e.name} (taken back)`, effect: "SUBTRACT", amount: e.amount });
    }
  }
  for (const loan of loans) {
    if (loan.payWithSalary && loan.loanMonth === month) {
      lines.push({ source: "LOAN", refId: loan.id, name: loan.name, effect: "ADD", amount: loan.amount });
    }
    const due = loanSchedule(loan, decimals).find((i) => i.month === month);
    if (due) {
      lines.push({
        source: "LOAN_INSTALMENT",
        refId: loan.id,
        name: `${loan.name}: instalment ${due.number} of ${loan.instalments}`,
        effect: "SUBTRACT",
        amount: due.amount,
      });
    }
  }
  return lines;
}

/** The months an entry touches: its own, and the next one for an advance (taken back then). */
export const entryMonths = (kind: PayrollEntryKind, month: string): string[] =>
  kind === "ADVANCE" ? [month, addMonths(month, 1)] : [month];

/** The months a loan touches: its own when paid with the salary, and every instalment month. */
export function loanMonths(loan: PayrollLoanInput, decimals: number): string[] {
  const months = loanSchedule(loan, decimals).map((i) => i.month);
  return loan.payWithSalary ? [loan.loanMonth, ...months] : months;
}

export function entryProblem(entry: { kind: string; name: string; effect: string; amount: string; month: string }): string | null {
  if (!(PAYROLL_ENTRY_KINDS as readonly string[]).includes(entry.kind)) return "Choose what kind of entry this is.";
  if (!entry.name.trim()) return "Enter a name.";
  if (entry.name.trim().length > MAX_ENTRY_NAME_LENGTH) return `A name can have at most ${MAX_ENTRY_NAME_LENGTH} characters.`;
  if (entry.effect !== "ADD" && entry.effect !== "SUBTRACT") return "Choose whether it adds to or takes from pay.";
  if (entry.kind !== "EXTRA" && entry.effect !== "ADD") return "Only an extra can take from pay.";
  if (!isPayrollMonth(entry.month)) return "Choose a month.";
  return amountProblem(entry.amount);
}

export function loanProblem(loan: { name: string; amount: string; loanMonth: string; instalments: number; instalmentAmount: string }): string | null {
  if (!loan.name.trim()) return "Enter a name.";
  if (loan.name.trim().length > MAX_ENTRY_NAME_LENGTH) return `A name can have at most ${MAX_ENTRY_NAME_LENGTH} characters.`;
  if (!isPayrollMonth(loan.loanMonth)) return "Choose the month the loan is given.";
  const amount = amountProblem(loan.amount);
  if (amount) return amount;
  if (!Number.isInteger(loan.instalments) || loan.instalments < 1 || loan.instalments > MAX_LOAN_INSTALMENTS) {
    return `Choose 1 to ${MAX_LOAN_INSTALMENTS} instalments.`;
  }
  const each = amountProblem(loan.instalmentAmount);
  if (each) return `Instalment: ${each}`;
  if (Number(loan.instalmentAmount) * (loan.instalments - 1) >= Number(loan.amount)) {
    return "The instalments pay the loan back before the last one. Lower the instalment or the number of instalments.";
  }
  return null;
}

const amountProblem = (amount: string): string | null =>
  salaryAmountProblem(amount) ? "Enter an amount above zero such as 250 or 250.50, without commas." : null;

export interface PayrollEntryRow {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  kind: PayrollEntryKind;
  effect: FormulaEffect;
  entryName: string;
  amount: string;
  month: string;
  note: string | null;
  receipts: number;
  /** A month it touches is finalised, so it can no longer change. */
  locked: boolean;
}

export interface PayrollEntryPage {
  items: PayrollEntryRow[];
  total: number;
  page: number;
  pageSize: number;
  currency: string;
}

export interface PayrollLoanRow {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  name: string;
  amount: string;
  loanMonth: string;
  instalments: number;
  instalmentAmount: string;
  payWithSalary: boolean;
  closedFrom: string | null;
  note: string | null;
  skips: string[];
  schedule: { month: string; number: number; amount: string; finalised: boolean }[];
  /** Taken back in finalised months. */
  repaid: string;
  locked: boolean;
}

export interface PayrollLoanPage {
  items: PayrollLoanRow[];
  total: number;
  page: number;
  pageSize: number;
  currency: string;
}

export interface PayrollReceipt {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  createdAt: string;
}

/** What a loan puts on each month: the payout and the instalment, as text to compare. */
function loanMonthMap(loan: PayrollLoanInput | null, decimals: number): Map<string, string> {
  const map = new Map<string, string>();
  if (!loan) return map;
  if (loan.payWithSalary) map.set(loan.loanMonth, `+${loan.amount}|${loan.name}`);
  for (const i of loanSchedule(loan, decimals)) {
    map.set(i.month, `${map.get(i.month) ?? ""}-${i.amount}|${i.number}/${loan.instalments}|${loan.name}`);
  }
  return map;
}

/**
 * The months whose pay a loan change alters (null before: added; null after: removed). A change is
 * refused when one of them is finalised, so closing a loan or skipping a coming month stays possible.
 */
export function loanChangedMonths(before: PayrollLoanInput | null, after: PayrollLoanInput | null, decimals: number): string[] {
  const a = loanMonthMap(before, decimals);
  const b = loanMonthMap(after, decimals);
  const months = new Set([...a.keys(), ...b.keys()]);
  return [...months].filter((m) => a.get(m) !== b.get(m)).sort();
}
