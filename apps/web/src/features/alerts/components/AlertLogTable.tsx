import React from "react";
import { BellOff, EmptyState, Pagination, Select, Skeleton, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { useAlertLogs } from "../hooks/useAlerts";
import { ALERT_TYPE, AlertCard } from "./AlertCard";

type TypeFilter = "ALL" | keyof typeof ALERT_TYPE;

/** The warnings that were sent or tried, newest first, as a feed with type tabs and a status filter. */
export const AlertLogTable: React.FC = () => {
  const { logs, isLoading, status, alertType, setStatus, setAlertType, pagination } = useAlertLogs();
  const pageCount = Math.max(1, Math.ceil(pagination.total / pagination.pageSize));
  const filtered = Boolean(status || alertType);

  return (
    <section className="space-y-3" aria-label="Alerts">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ToggleGroup
          type="single"
          value={alertType ?? "ALL"}
          onValueChange={(v) => v && setAlertType(v === "ALL" ? undefined : (v as Exclude<TypeFilter, "ALL">))}
          aria-label="Show alerts by type"
        >
          <ToggleGroupItem value="ALL" className="px-3 py-1.5">
            All alerts
          </ToggleGroupItem>
          {(Object.keys(ALERT_TYPE) as (keyof typeof ALERT_TYPE)[]).map((t) => {
            const Icon = ALERT_TYPE[t].icon;
            return (
              <ToggleGroupItem key={t} value={t} className="gap-1.5 px-3 py-1.5">
                <Icon className="h-3.5 w-3.5" />
                {ALERT_TYPE[t].label}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
        <div className="w-40">
          <Select
            aria-label="Show alerts by status"
            value={status ?? ""}
            onChange={(e) => setStatus((e.target.value || undefined) as typeof status)}
          >
            <option value="">Any status</option>
            <option value="SENT">Sent</option>
            <option value="FAILED">Not sent</option>
            <option value="PENDING">Waiting</option>
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {isLoading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title={filtered ? "No alerts match these filters" : "No alerts yet"}
            description={
              filtered
                ? "Try another type or status."
                : "When someone passes a limit, the warning shows up here on the sending day."
            }
            className="py-14"
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {logs.map((a) => (
              <AlertCard key={a.id} alert={a} />
            ))}
          </ul>
        )}
      </div>

      <Pagination
        page={pagination.page}
        pageCount={pageCount}
        onPageChange={pagination.onPageChange}
        total={pagination.total}
        pageSize={pagination.pageSize}
        noun="alerts"
      />
    </section>
  );
};
