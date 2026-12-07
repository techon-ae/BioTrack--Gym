// Salaries and how people are paid. Pure rules shared by the API and the web (tests in payroll.test.ts).
// Pay is monthly and one currency per company. Amounts travel as text so no cent is lost in a float.

export const PAYMENT_METHODS = ["BANK_TRANSFER", "CASH", "CHEQUE"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  BANK_TRANSFER: "Bank transfer",
  CASH: "Cash",
  CHEQUE: "Cheque",
};

/** Up to 10 digits before the point and 3 after (some currencies have three), more than zero. */
export function salaryAmountProblem(text: string): string | null {
  if (!/^\d{1,10}(\.\d{1,3})?$/.test(text)) return "Enter an amount such as 6000 or 6000.50, without commas.";
  return Number(text) > 0 ? null : "The salary must be more than zero.";
}

/** A real calendar day written YYYY-MM-DD, from 2000 to 2100. */
export function salaryDateProblem(date: string): string | null {
  const real = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date);
  return real && date >= "2000-01-01" && date <= "2100-12-31" ? null : "Choose the date the salary starts.";
}

export const currencyProblem = (code: string): string | null =>
  /^[A-Z]{3}$/.test(code) ? null : "Enter the three-letter currency code, such as AED, INR or USD.";

/** Spaces and dashes are only for reading an account number or IBAN, so they are not kept. */
export const normalizeAccountNumber = (text: string): string => text.replace(/[\s-]/g, "").toUpperCase();

export function accountNumberProblem(normalized: string): string | null {
  return /^[A-Z0-9]{4,34}$/.test(normalized) ? null : "An account number or IBAN has 4 to 34 letters and digits.";
}

export const maskedAccountNumber = (last4: string): string => `**** ${last4}`;

/** The salary in force on a day (the latest that has started), or null when none has. */
export function salaryOn<T extends { effectiveFrom: string }>(salaries: readonly T[], date: string): T | null {
  return salaries.reduce<T | null>(
    (best, s) => (s.effectiveFrom <= date && (!best || s.effectiveFrom > best.effectiveFrom) ? s : best),
    null
  );
}

/** "6,000.00" or "125.500": two decimals, three only when used. */
export const formatAmount = (amount: string): string =>
  Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });

export interface PayrollEmployeeRow {
  employeeId: string;
  name: string;
  code: string;
  branchName: string | null;
  departmentName: string | null;
  endDate: string | null;
  /** In force today, else the first one still to start. Null: no salary yet. */
  amount: string | null;
  effectiveFrom: string | null;
  paymentMethod: PaymentMethod | null;
  /** The salary formulas chosen for this person. */
  formulaIds: string[];
}

export interface PayrollEmployeeOption {
  id: string;
  name: string;
  code: string;
  departmentName: string | null;
}

export interface PayrollEmployeePage {
  items: PayrollEmployeeRow[];
  total: number;
  page: number;
  pageSize: number;
  currency: string;
  /** Only someone who sees the whole company, and only while no salary is saved. */
  canChangeCurrency: boolean;
  today: string;
}

export interface SalaryEntry {
  id: string;
  effectiveFrom: string;
  amount: string;
  addedBy: string | null;
  createdAt: string;
}

export interface PaymentDetails {
  method: PaymentMethod;
  bankName: string | null;
  accountHolder: string | null;
  /** The whole number, only for someone who may change payroll. */
  accountNumber: string | null;
  accountLast4: string | null;
}

export interface EmployeePayroll {
  employeeId: string;
  name: string;
  code: string;
  salaries: SalaryEntry[];
  payment: PaymentDetails | null;
  /** False for one's own record, unless one is the Company Admin. */
  canChange: boolean;
}
