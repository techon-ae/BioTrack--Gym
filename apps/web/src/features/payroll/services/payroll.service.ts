import { apiClient } from "@/lib/api-client";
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

const json = (data: unknown) => JSON.stringify(data);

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
};
