// The monthly salary calculation. Pure, so the API and the tests agree (tests in payroll-run.test.ts).
//
// Basic salary is shared over calendar days: someone employed for part of a month is paid for those
// days, and a salary that changes inside the month counts each amount for its own days. Each formula
// then adds to or takes from that basic. Every amount is rounded to the currency's decimals before it
// is added up, so the totals always match the lines.

import { salaryOn } from "./payroll.ts";
import {
  evaluateFormula,
  parseFormula,
  type FormulaEffect,
  type FormulaKind,
  type FormulaNode,
  type PayrollFormula,
} from "./payroll-formulas.ts";
import type { PayExtraLine } from "./payroll-entries.ts";

export const PAYROLL_RUN_STATUSES = ["DRAFT", "FINAL"] as const;
export type PayrollRunStatus = (typeof PAYROLL_RUN_STATUSES)[number];

/** Amounts are kept in numeric(13,3). */
const MAX_AMOUNT = 9_999_999_999;

/** First and last day of a month written YYYY-MM, and how many days it has. */
export function payrollMonthDates(month: string): { from: string; to: string; days: number } {
  const [year, number] = month.split("-").map(Number);
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(days).padStart(2, "0")}`, days };
}

/** A month can be calculated once its last day is over (`today` is the company's own date). */
export function payrollMonthProblem(month: string, today: string): string | null {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return "Choose a month.";
  return payrollMonthDates(month).to < today ? null : "This month is not over yet. Calculate it after its last day.";
}

export function currencyDecimals(currency: string): number {
  try {
    const found = new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
    return Math.min(found ?? 2, 3);
  } catch {
    return 2;
  }
}

/** Saved attendance of one person for one month. Null means it is not known for every day. */
export interface PayrollAttendance {
  payableDays: number;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  unpaidLeaveDays: number;
  holidayDays: number;
  weekendDays: number;
  workingDays: number | null;
  requiredMinutes: number | null;
  workedMinutes: number;
  /** Late and early minutes that are deducted (present days only). */
  lateMinutes: number;
  earlyMinutes: number;
  /** Daily overtime plus the weekly overtime not already counted in it. */
  overtimeMinutes: number;
  ot1Minutes: number;
  ot2Minutes: number;
  ot3Minutes: number;
  leaveDays: Record<string, number>;
  /** Days saved for the month, and those that need a look before paying. */
  savedDays: number;
  incompleteDays: number;
  unfinishedDays: number;
  waitingDays: number;
}

export const NO_ATTENDANCE: PayrollAttendance = {
  payableDays: 0,
  presentDays: 0,
  halfDays: 0,
  absentDays: 0,
  unpaidLeaveDays: 0,
  holidayDays: 0,
  weekendDays: 0,
  workingDays: 0,
  requiredMinutes: 0,
  workedMinutes: 0,
  lateMinutes: 0,
  earlyMinutes: 0,
  overtimeMinutes: 0,
  ot1Minutes: 0,
  ot2Minutes: 0,
  ot3Minutes: 0,
  leaveDays: {},
  savedDays: 0,
  incompleteDays: 0,
  unfinishedDays: 0,
  waitingDays: 0,
};

/** One salary and the days of the month it paid for. */
export interface SalaryPart {
  amount: string;
  from: string;
  to: string;
  days: number;
}

export interface PayLine {
  formulaId: string;
  name: string;
  kind: FormulaKind;
  effect: FormulaEffect;
  leaveType: string | null;
  expression: string;
  /** Null when the formula could not be worked out. */
  amount: string | null;
  error: string | null;
}

export interface PayDetails {
  calendarDays: number;
  employedDays: number;
  paidDays: number;
  /** The monthly salary formulas see as `basic_salary`. */
  monthlySalary: string;
  salaries: SalaryPart[];
  lines: PayLine[];
  /** One-off pay: extras, advances, reimbursements and loans (empty on runs calculated before them). */
  extras: PayExtraLine[];
  /** The value of every formula variable that was known, as used. */
  figures: Record<string, number>;
}

export interface PayResult {
  basic: string;
  additions: string;
  deductions: string;
  net: string;
  /** Must be put right before the month can be finalised. */
  problems: string[];
  /** Worth a look; they do not stop anything. */
  warnings: string[];
  details: PayDetails;
}

export interface PayInput {
  month: string;
  joinDate: string | null;
  endDate: string | null;
  salaries: readonly { effectiveFrom: string; amount: string }[];
  formulas: readonly PayrollFormula[];
  attendance: PayrollAttendance;
  currency: string;
  /** One-off pay of the month (`entryLines`). */
  extras?: readonly PayExtraLine[];
}

const dayText = (month: string, day: number) => `${month}-${String(day).padStart(2, "0")}`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The days of the month the person was employed, grouped by the salary in force on them. */
function salaryDays(input: PayInput) {
  const { from, to, days } = payrollMonthDates(input.month);
  const first = input.joinDate && input.joinDate > from ? input.joinDate : from;
  const last = input.endDate && input.endDate < to ? input.endDate : to;
  const parts: SalaryPart[] = [];
  let employedDays = 0;
  for (let day = 1; day <= days; day += 1) {
    const date = dayText(input.month, day);
    if (date < first || date > last) continue;
    employedDays += 1;
    const salary = salaryOn(input.salaries, date);
    if (!salary) continue;
    const open = parts[parts.length - 1];
    if (open && open.amount === salary.amount) {
      open.to = date;
      open.days += 1;
    } else {
      parts.push({ amount: salary.amount, from: date, to: date, days: 1 });
    }
  }
  return { calendarDays: days, employedDays, parts };
}

const hours = (minutes: number) => Math.round((minutes / 60) * 10_000) / 10_000;

/** Every variable that is known for this person. One that is not is left out. */
function figuresFor(attendance: PayrollAttendance, basicSalary: number, calendarDays: number): Record<string, number> {
  const figures: Record<string, number> = {
    basic_salary: basicSalary,
    calendar_days: calendarDays,
    payable_days: attendance.payableDays,
    present_days: attendance.presentDays,
    half_days: attendance.halfDays,
    absent_days: attendance.absentDays,
    unpaid_leave_days: attendance.unpaidLeaveDays,
    holiday_days: attendance.holidayDays,
    weekend_days: attendance.weekendDays,
    worked_hours: hours(attendance.workedMinutes),
    late_hours: hours(attendance.lateMinutes),
    early_hours: hours(attendance.earlyMinutes),
    overtime_hours: hours(attendance.overtimeMinutes),
    ot1_hours: hours(attendance.ot1Minutes),
    ot2_hours: hours(attendance.ot2Minutes),
    ot3_hours: hours(attendance.ot3Minutes),
  };
  if (attendance.workingDays !== null) figures.working_days = attendance.workingDays;
  if (attendance.requiredMinutes !== null) figures.required_hours = hours(attendance.requiredMinutes);
  return figures;
}

function usedVariables(node: FormulaNode, into: Set<string> = new Set()): Set<string> {
  if (node.type === "variable") into.add(node.name);
  else if (node.type === "negate") usedVariables(node.of, into);
  else if (node.type === "operation") {
    usedVariables(node.left, into);
    usedVariables(node.right, into);
  } else if (node.type === "call") node.args.forEach((a) => usedVariables(a, into));
  return into;
}

/** One formula's amount in the smallest unit of the currency, or why there is none. */
function formulaAmount(
  formula: PayrollFormula,
  figures: Record<string, number>,
  attendance: PayrollAttendance,
  factor: number
): { units: number } | { error: string } {
  const parsed = parseFormula(formula.expression, formula.kind);
  if (!parsed.ok) return { error: parsed.error };
  const values = formula.leaveType ? { ...figures, leave_days: attendance.leaveDays[formula.leaveType] ?? 0 } : figures;
  const used = usedVariables(parsed.node);
  if ((used.has("working_days") && !("working_days" in values)) || (used.has("required_hours") && !("required_hours" in values))) {
    return { error: "Required time is not saved for every day. Recalculate attendance for this month." };
  }
  const result = evaluateFormula(parsed.node, values);
  if (!result.ok) return { error: result.error };
  const units = toUnits(result.value, factor);
  if (units < 0) return { error: "The result is below zero. Use max(0, ...) if nothing should be paid then." };
  if (units > MAX_AMOUNT * factor) return { error: "The result is too large." };
  return { units };
}

// toFixed first, so 1.005 held as 1.00499999 still rounds up.
const toUnits = (value: number, factor: number) => Math.round(Number((value * factor).toFixed(6))) || 0;

/** The pay of one person for one month, or null when no salary covers any day of it. */
export function calculatePay(input: PayInput): PayResult | null {
  const { calendarDays, employedDays, parts } = salaryDays(input);
  const paidDays = parts.reduce((sum, p) => sum + p.days, 0);
  if (paidDays === 0) return null;

  const decimals = currencyDecimals(input.currency);
  const factor = 10 ** decimals;
  const text = (units: number) => (units / factor).toFixed(decimals);
  const weighted = parts.reduce((sum, p) => sum + Number(p.amount) * p.days, 0);
  const basicUnits = toUnits(weighted / calendarDays, factor);
  const monthlySalary = toUnits(weighted / paidDays, factor) / factor;

  const { attendance } = input;
  const figures = figuresFor(attendance, monthlySalary, calendarDays);
  const problems: string[] = [];
  let additions = 0;
  let deductions = 0;
  const lines = input.formulas.map((formula): PayLine => {
    const line = {
      formulaId: formula.id,
      name: formula.name,
      kind: formula.kind,
      effect: formula.effect,
      leaveType: formula.leaveType,
      expression: formula.expression,
    };
    let result = formulaAmount(formula, figures, attendance, factor);
    // The totals are kept in the same kind of column as one amount.
    if ("units" in result && (formula.effect === "ADD" ? additions : deductions) + result.units > MAX_AMOUNT * factor) {
      result = { error: "The total is too large." };
    }
    if ("error" in result) {
      problems.push(`${formula.name}: ${result.error}`);
      return { ...line, amount: null, error: result.error };
    }
    if (formula.effect === "ADD") additions += result.units;
    else deductions += result.units;
    return { ...line, amount: text(result.units), error: null };
  });

  const extras = (input.extras ?? []).map((line) => ({ ...line, amount: text(toUnits(Number(line.amount), factor)) }));
  for (const line of extras) {
    const units = toUnits(Number(line.amount), factor);
    if (line.effect === "ADD") additions += units;
    else deductions += units;
  }
  if (additions > MAX_AMOUNT * factor || deductions > MAX_AMOUNT * factor) problems.push("The total is too large.");

  const net = basicUnits + additions - deductions;
  if (net < 0) problems.push("Deductions are more than the pay.");

  const warnings: string[] = [];
  if (paidDays < employedDays) warnings.push(`No salary for ${plural(employedDays - paidDays, "day")} of this month.`);
  if (attendance.savedDays === 0) warnings.push("No attendance is saved for this month.");
  if (attendance.incompleteDays) warnings.push(`${plural(attendance.incompleteDays, "day")} with a missing punch, not counted as payable.`);
  if (attendance.unfinishedDays) warnings.push(`${plural(attendance.unfinishedDays, "day")} not finished, not counted.`);
  if (attendance.waitingDays) warnings.push(`${plural(attendance.waitingDays, "day")} still waiting to be recalculated.`);

  return {
    basic: text(basicUnits),
    additions: text(additions),
    deductions: text(deductions),
    net: text(net),
    problems,
    warnings,
    details: {
      calendarDays,
      employedDays,
      paidDays,
      monthlySalary: monthlySalary.toFixed(decimals),
      salaries: parts,
      lines,
      extras,
      figures,
    },
  };
}

export interface PayrollRunSummary {
  id: string;
  month: string;
  status: PayrollRunStatus;
  currency: string;
  /** People, problems and totals count only those in the viewer's data access. */
  people: number;
  withProblems: number;
  basic: string;
  additions: string;
  deductions: string;
  net: string;
  calculatedAt: string;
  /** One-off pay changed after the draft was calculated, so it must be calculated again. */
  inputsChanged: boolean;
  finalisedAt: string | null;
}

export interface PayrollRunPerson {
  employeeId: string;
  name: string;
  code: string;
}

export interface PayrollRunLine extends PayrollRunPerson {
  branchName: string | null;
  departmentName: string | null;
  basic: string;
  additions: string;
  deductions: string;
  net: string;
  problems: string[];
  warnings: string[];
  details: PayDetails;
}

export interface PayrollRunPage {
  run: PayrollRunSummary;
  items: PayrollRunLine[];
  total: number;
  page: number;
  pageSize: number;
  /** Employed in the month with no salary. Only for someone who sees the whole company. */
  leftOut: PayrollRunPerson[];
}
