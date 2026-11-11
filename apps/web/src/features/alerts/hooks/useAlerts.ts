import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ALERT_LOGS_PAGE_SIZE, alertsApi, type AlertLogFilters } from "../services/alerts.service";

const ALERT_LOGS_KEY = ["alerts", "logs"] as const;

/** Alerts that were sent or tried, newest first, paged on the server. */
export function useAlertLogs() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<AlertLogFilters["status"]>();
  const [alertType, setAlertType] = useState<AlertLogFilters["alertType"]>();

  const query = useQuery({
    queryKey: [...ALERT_LOGS_KEY, { page, status, alertType }],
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
