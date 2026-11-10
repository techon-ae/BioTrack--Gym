import { apiClient } from "@/lib/api-client";
import type { AlertLogPage, AlertSettings } from "@biometric/shared";

export const ALERT_LOGS_PAGE_SIZE = 20;

export interface AlertLogFilters {
  page: number;
  status?: "PENDING" | "SENT" | "FAILED";
  alertType?: "LATE" | "EARLY_LEAVE" | "ABSENCE";
}

export const alertsApi = {
  getSettings: () => apiClient<AlertSettings>("/alerts/settings"),

  updateSettings: (settings: AlertSettings) =>
    apiClient<AlertSettings>("/alerts/settings", {
      method: "PATCH",
      body: JSON.stringify(settings),
    }),

  getLogs: ({ page, status, alertType }: AlertLogFilters) => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(ALERT_LOGS_PAGE_SIZE) });
    if (status) params.set("status", status);
    if (alertType) params.set("alertType", alertType);
    return apiClient<AlertLogPage>(`/alerts/logs?${params.toString()}`);
  },
};
