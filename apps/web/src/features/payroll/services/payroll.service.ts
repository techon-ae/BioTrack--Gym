import { API_BASE_URL, apiClient } from "@/lib/api-client";
import type {
  EmployeePayroll,
  FormulaEffect,
  FormulaKind,
  PaymentMethod,
  PayrollEmployeeOption,
  PayrollEmployeePage,
  PayrollFormula,
  PayrollRunPage,
  PayrollRunSummary,
  PayrollEntryKind,
  PayrollEntryPage,
  PayrollLoanPage,
  PayrollReceipt,
  PayrollReportKind,
  PayrollReportPage,
  MyPayslip,
} from "@biometric/shared";

export interface PayrollListParams {
  page: number;
  pageSize: number;
  search?: string;
}

export interface PaymentInput {
  method: PaymentMethod;
  bankName?: string;
  accountHolder?: string;
  accountNumber?: string;
}

export interface FormulaInput {
  name: string;
  kind: FormulaKind;
  effect: FormulaEffect;
  leaveType?: string;
  expression: string;
  remarks?: string;
}

export interface PayrollRunParams extends PayrollListParams {
  attention: boolean;
}

export interface EntryInput {
  employeeId: string;
  kind: PayrollEntryKind;
  month: string;
  name: string;
  effect: FormulaEffect;
  amount: string;
  note?: string;
}

export interface LoanInput {
  employeeId: string;
  name: string;
  amount: string;
  loanMonth: string;
  instalments: number;
  instalmentAmount: string;
  payWithSalary: boolean;
  note?: string;
}

export interface EntryListParams extends PayrollListParams {
  month?: string;
  kind?: PayrollEntryKind;
}

export interface LoanListParams extends PayrollListParams {
  all: boolean;
}

const json = (data: unknown) => JSON.stringify(data);
const listQuery = (p: PayrollListParams) => {
  const q = new URLSearchParams({ page: String(p.page), pageSize: String(p.pageSize) });
  if (p.search) q.set("search", p.search);
  return q;
};

export interface PayrollReportParams extends PayrollListParams {
  from: string;
  to: string;
}

const reportQuery = (p: PayrollReportParams, format?: string) => {
  const q = listQuery(p);
  q.set("from", p.from);
  q.set("to", p.to);
  if (format) {
    q.delete("page");
    q.delete("pageSize");
    q.set("format", format);
  }
  return q;
};

export const payrollApi = {
  employees: (p: PayrollListParams) => {
    const q = new URLSearchParams({ page: String(p.page), pageSize: String(p.pageSize) });
    if (p.search) q.set("search", p.search);
    return apiClient<PayrollEmployeePage>(`/payroll/employees?${q}`);
  },
  employee: (id: string) => apiClient<EmployeePayroll>(`/payroll/employees/${id}`),
  addSalary: (id: string, input: { amount: string; effectiveFrom: string }) =>
    apiClient<{ id: string }>(`/payroll/employees/${id}/salaries`, { method: "POST", body: json(input) }),
  removeSalary: (salaryId: string) => apiClient<{ removed: boolean }>(`/payroll/salaries/${salaryId}`, { method: "DELETE" }),
  savePayment: (id: string, input: PaymentInput) =>
    apiClient<{ saved: boolean }>(`/payroll/employees/${id}/payment`, { method: "PUT", body: json(input) }),
  saveCurrency: (currency: string) => apiClient<{ currency: string }>("/payroll/currency", { method: "PUT", body: json({ currency }) }),
  employeeOptions: () => apiClient<PayrollEmployeeOption[]>("/payroll/employee-options"),
  saveStructure: (employeeIds: string[], formulaIds: string[]) =>
    apiClient<{ saved: number }>("/payroll/structures", { method: "PUT", body: json({ employeeIds, formulaIds }) }),
  formulas: () => apiClient<PayrollFormula[]>("/payroll/formulas"),
  saveFormula: (id: string | undefined, input: FormulaInput) =>
    apiClient<{ id: string }>(id ? `/payroll/formulas/${id}` : "/payroll/formulas", { method: id ? "PUT" : "POST", body: json(input) }),
  removeFormula: (id: string) => apiClient<{ removed: boolean }>(`/payroll/formulas/${id}`, { method: "DELETE" }),
  runs: () => apiClient<PayrollRunSummary[]>("/payroll/runs"),
  run: (id: string, p: PayrollRunParams) => {
    const q = new URLSearchParams({ page: String(p.page), pageSize: String(p.pageSize) });
    if (p.search) q.set("search", p.search);
    if (p.attention) q.set("attention", "true");
    return apiClient<PayrollRunPage>(`/payroll/runs/${id}?${q}`);
  },
  calculateRun: (month: string) => apiClient<{ id: string }>("/payroll/runs", { method: "POST", body: json({ month }) }),
  finaliseRun: (id: string, calculatedAt: string) =>
    apiClient<{ finalised: boolean }>(`/payroll/runs/${id}/finalise`, { method: "POST", body: json({ calculatedAt }) }),
  reopenRun: (id: string) => apiClient<{ reopened: boolean }>(`/payroll/runs/${id}/reopen`, { method: "POST" }),
  removeRun: (id: string) => apiClient<{ removed: boolean }>(`/payroll/runs/${id}`, { method: "DELETE" }),
  entries: (p: EntryListParams) => {
    const q = listQuery(p);
    if (p.month) q.set("month", p.month);
    if (p.kind) q.set("kind", p.kind);
    return apiClient<PayrollEntryPage>(`/payroll/entries?${q}`);
  },
  saveEntry: (id: string | undefined, input: EntryInput) =>
    apiClient<{ id: string }>(id ? `/payroll/entries/${id}` : "/payroll/entries", { method: id ? "PUT" : "POST", body: json(input) }),
  removeEntry: (id: string) => apiClient<{ removed: boolean }>(`/payroll/entries/${id}`, { method: "DELETE" }),
  receipts: (id: string) => apiClient<PayrollReceipt[]>(`/payroll/entries/${id}/receipts`),
  addReceipt: (id: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return apiClient<PayrollReceipt[]>(`/payroll/entries/${id}/receipts`, { method: "POST", body });
  },
  removeReceipt: (id: string, receiptId: string) =>
    apiClient<PayrollReceipt[]>(`/payroll/entries/${id}/receipts/${receiptId}`, { method: "DELETE" }),
  /** A plain link: the sign-in cookie goes with it and the browser saves the file. */
  receiptUrl: (id: string, receiptId: string) => `${API_BASE_URL}/payroll/entries/${id}/receipts/${receiptId}`,
  loans: (p: LoanListParams) => {
    const q = listQuery(p);
    if (p.all) q.set("all", "true");
    return apiClient<PayrollLoanPage>(`/payroll/loans?${q}`);
  },
  saveLoan: (id: string | undefined, input: LoanInput) =>
    apiClient<{ id: string }>(id ? `/payroll/loans/${id}` : "/payroll/loans", { method: id ? "PUT" : "POST", body: json(input) }),
  removeLoan: (id: string) => apiClient<{ removed: boolean }>(`/payroll/loans/${id}`, { method: "DELETE" }),
  skipMonth: (id: string, month: string) => apiClient<{ skipped: boolean }>(`/payroll/loans/${id}/skips`, { method: "POST", body: json({ month }) }),
  unskipMonth: (id: string, month: string) => apiClient<{ skipped: boolean }>(`/payroll/loans/${id}/skips/${month}`, { method: "DELETE" }),
  closeLoan: (id: string, month: string) => apiClient<{ closedFrom: string }>(`/payroll/loans/${id}/close`, { method: "POST", body: json({ month }) }),
  reopenLoan: (id: string) => apiClient<{ closedFrom: null }>(`/payroll/loans/${id}/close`, { method: "DELETE" }),
  report: (kind: PayrollReportKind, p: PayrollReportParams) => apiClient<PayrollReportPage>(`/payroll/reports/${kind}?${reportQuery(p)}`),
  /** Plain links: the sign-in cookie goes with them and the browser saves the file. */
  reportFileUrl: (kind: PayrollReportKind, p: PayrollReportParams, format: "csv" | "xlsx" | "pdf") =>
    `${API_BASE_URL}/payroll/reports/${kind}/export?${reportQuery({ ...p, page: 1, pageSize: 1 }, format)}`,
  payslipUrl: (runId: string, employeeId: string) => `${API_BASE_URL}/payroll/runs/${runId}/payslips/${employeeId}`,
  myPayslips: () => apiClient<MyPayslip[]>("/payroll/mine"),
  myPayslipUrl: (runId: string) => `${API_BASE_URL}/payroll/mine/${runId}/pdf`,
};
