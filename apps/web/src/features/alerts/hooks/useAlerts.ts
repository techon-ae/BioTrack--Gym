import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import type { AlertSettings } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { ALERT_LOGS_PAGE_SIZE, alertsApi, type AlertLogFilters } from "../services/alerts.service";

const alertsKeys = {
  settings: ["alerts", "settings"] as const,
  logs: ["alerts", "logs"] as const,
};

/** Alert limits and schedule (saved on the company rule set). */
export function useAlertSettings() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: alertsKeys.settings, queryFn: alertsApi.getSettings });

  const save = useMutation({
    mutationFn: alertsApi.updateSettings,
    onSuccess: (saved) => {
      queryClient.setQueryData(alertsKeys.settings, saved);
      toast.success("Alert settings saved");
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the alert settings")),
  });

  return {
    settings: query.data ?? null,
    isLoading: query.isLoading,
    isSaving: save.isPending,
    save: (settings: AlertSettings) => save.mutateAsync(settings).catch(() => undefined),
  };
}

/** Alerts that were sent or tried, newest first, paged on the server. */
export function useAlertLogs() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<AlertLogFilters["status"]>();
  const [alertType, setAlertType] = useState<AlertLogFilters["alertType"]>();

  const query = useQuery({
    queryKey: [...alertsKeys.logs, { page, status, alertType }],
    queryFn: () => alertsApi.getLogs({ page, status, alertType }),
    placeholderData: keepPreviousData,
  });

  return {
    logs: query.data?.items ?? [],
    isLoading: query.isLoading,
    status,
    alertType,
    setStatus: (value: AlertLogFilters["status"]) => {
      setStatus(value);
      setPage(1);
    },
    setAlertType: (value: AlertLogFilters["alertType"]) => {
      setAlertType(value);
      setPage(1);
    },
    pagination: {
      page,
      pageSize: ALERT_LOGS_PAGE_SIZE,
      total: query.data?.total ?? 0,
      onPageChange: setPage,
    },
  };
}
