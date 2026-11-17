import { useQuery } from "@tanstack/react-query";
import { addDays } from "@biometric/shared";
import { apiClient } from "@/lib/api-client";
import { localToday } from "@/lib/local-date";

export interface OverviewDay {
  date: string;
  present: number;
  absent: number;
  notIn: number;
  leave: number;
  late: number;
  overtimeMinutes: number;
}
export interface OverviewDepartment {
  name: string;
  present: number;
  total: number;
}
export interface DashboardOverview {
  days: OverviewDay[];
  departments: OverviewDepartment[];
}

/** The last 7 days of attendance totals, and today per department, for the dashboard charts. */
export function useDashboardOverview(enabled: boolean, branchId: string | null) {
  const to = localToday();
  const from = addDays(to, -6);
  return useQuery({
    queryKey: ["attendance", "overview", from, to, branchId],
    queryFn: () => {
      const params = new URLSearchParams({ from, to });
      if (branchId) params.set("branchId", branchId);
      return apiClient<DashboardOverview>(`/attendance/overview?${params.toString()}`);
    },
    enabled,
    refetchInterval: 60_000,
  });
}
