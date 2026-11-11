import { apiClient } from "@/lib/api-client";
import type { AlertLogPage } from "@biometric/shared";

export const ALERT_LOGS_PAGE_SIZE = 20;

export interface AlertLogFilters {
  page: number;
  status?: "PENDING" | "SENT" | "FAILED";
  alertType?: "LATE" | "EARLY_LEAVE" | "ABSENCE";
}

export const alertsApi = {
  getLogs: ({ page, status, alertType }: AlertLogFilters) => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(ALERT_LOGS_PAGE_SIZE) });
    if (status) params.set("status", status);
    if (alertType) params.set("alertType", alertType);
    return apiClient<AlertLogPage>(`/alerts/logs?${params.toString()}`);
  },
};
