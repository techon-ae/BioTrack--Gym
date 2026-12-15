import { apiClient } from "@/lib/api-client";
import type { DashboardPeriod, ExpiryDays, GymDashboard } from "@biometric/shared";

export interface GymDashboardParams {
  period: DashboardPeriod;
  from: string;
  to: string;
  expiryDays: ExpiryDays;
  branchId: string | null;
}

export const gymDashboardApi = {
  get: (p: GymDashboardParams) => {
    const search = new URLSearchParams({ period: p.period, expiryDays: String(p.expiryDays) });
    if (p.period === "custom") {
      search.set("from", p.from);
      search.set("to", p.to);
    }
    if (p.branchId) search.set("branchId", p.branchId);
    return apiClient<GymDashboard>(`/dashboard/gym?${search}`);
  },
};
