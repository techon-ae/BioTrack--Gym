import { apiClient } from "@/lib/api-client";
import type { CustomLeaveType, LeaveAdjustmentInput, LeaveBalance, LeaveBalancePage, LeavePolicy, LeaveType } from "@biometric/shared";

export interface BalanceParams {
  year: number;
  page: number;
  pageSize: number;
  search?: string;
}

export interface LeaveAdjustmentItem {
  id: string;
  leaveType: LeaveType;
  days: number;
  reason: string;
  byName: string | null;
  createdAt: string;
}

const json = (data: unknown) => JSON.stringify(data);

export const leaveApi = {
  types: () => apiClient<CustomLeaveType[]>("/leave/types"),
  createType: (name: string) => apiClient<CustomLeaveType[]>("/leave/types", { method: "POST", body: json({ name }) }),
  setTypeActive: (id: string, isActive: boolean) => apiClient<CustomLeaveType[]>(`/leave/types/${id}`, { method: "PATCH", body: json({ isActive }) }),
  policies: () => apiClient<LeavePolicy[]>("/leave/policies"),
  savePolicies: (items: LeavePolicy[]) => apiClient<LeavePolicy[]>("/leave/policies", { method: "PUT", body: json({ items }) }),
  balances: (p: BalanceParams) => {
    const q = new URLSearchParams({ year: String(p.year), page: String(p.page), pageSize: String(p.pageSize) });
    if (p.search) q.set("search", p.search);
    return apiClient<LeaveBalancePage>(`/leave/balances?${q}`);
  },
  mine: (year: number) => apiClient<{ year: number; balances: LeaveBalance[] }>(`/leave/mine?year=${year}`),
  adjustments: (employeeId: string, year: number) => apiClient<LeaveAdjustmentItem[]>(`/leave/adjustments/${employeeId}/${year}`),
  adjust: (input: LeaveAdjustmentInput) => apiClient<{ id: string }>("/leave/adjustments", { method: "POST", body: json(input) }),
};
