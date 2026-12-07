import { apiClient } from "@/lib/api-client";
import type { EmployeePayroll, PaymentMethod, PayrollEmployeePage } from "@biometric/shared";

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
};
