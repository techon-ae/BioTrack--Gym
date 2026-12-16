import React, { useMemo, useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { DataTable, FilterBar, FilterSelect, StatCard, StatusBadge, formatInstantDateTime, type ColumnDef } from "@biometric/ui";
import { tr } from "@/i18n";
import { settingsApi } from "../services/settings.service";
import type { WhatsAppLogItem, WhatsAppLogKind, WhatsAppLogStatus } from "../services/settings.types";

const PAGE_SIZE = 25;
const KIND_LABEL: Record<WhatsAppLogKind, string> = {
  REMINDER: "Membership reminder",
  BALANCE: "Balance reminder",
  RENEWAL: "Renewal message",
  DAILY_REPORT: "Daily report",
};
const STATUS_LABEL: Record<WhatsAppLogStatus, string> = { SENT: "Sent", FAILED: "Failed", PENDING: "Sending" };
const STATUS_TONE: Record<WhatsAppLogStatus, "success" | "danger" | "warning"> = { SENT: "success", FAILED: "danger", PENDING: "warning" };

/** Every WhatsApp message the system sent or tried to send: when, to whom, and why one failed. */
export const WhatsAppLogTab: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(1);
  const log = useQuery({
    queryKey: ["settings", "whatsapp", "log", status, kind, page],
    queryFn: () => settingsApi.getWhatsAppLog({ status, kind, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
  const data = log.data;

  const columns = useMemo<ColumnDef<WhatsAppLogItem, unknown>[]>(
    () => [
      { id: "when", header: tr("When"), cell: ({ row }) => <span className="whitespace-nowrap">{formatInstantDateTime(row.original.createdAt)}</span> },
      { id: "kind", header: tr("Message"), cell: ({ row }) => tr(KIND_LABEL[row.original.kind] ?? row.original.kind) },
      {
        id: "to",
        header: tr("To"),
        cell: ({ row }) => (
          <span>
            {row.original.memberName ?? tr("Manager")}
            {row.original.memberCode && <span className="ms-2 text-xs text-ink-3">{row.original.memberCode}</span>}
            <span className="block text-xs tabular-nums text-ink-3">{row.original.toNumber}</span>
          </span>
        ),
      },
      {
        id: "status",
        header: tr("Status"),
        cell: ({ row }) => <StatusBadge status={row.original.status} label={tr(STATUS_LABEL[row.original.status])} tone={STATUS_TONE[row.original.status]} />,
      },
      { id: "error", header: tr("Reason"), cell: ({ row }) => <span className="text-ink-2">{row.original.error ?? ""}</span> },
    ],
    []
  );

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-ink-3">
        {enabled
          ? tr("Sending is on. Messages go out once a day at the times set in Reminders and report.")
          : tr("Sending is off. Turn it on with the master switch in the Connection tab.")}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label={tr("Sent")} value={data?.last30Days.sent ?? 0} hint={tr("Last 30 days")} icon={CheckCircle2} />
        <StatCard label={tr("Failed")} value={data?.last30Days.failed ?? 0} hint={tr("Last 30 days")} icon={AlertTriangle} tone="bg-rose-50 text-rose-600" />
        <StatCard label={tr("Sending")} value={data?.last30Days.pending ?? 0} hint={tr("Waiting for the service")} icon={Clock} tone="bg-amber-50 text-amber-600" />
      </div>
      <FilterBar>
        <FilterSelect label={tr("Status")} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">{tr("Any status")}</option>
          {(Object.keys(STATUS_LABEL) as WhatsAppLogStatus[]).map((s) => (
            <option key={s} value={s}>{tr(STATUS_LABEL[s])}</option>
          ))}
        </FilterSelect>
        <FilterSelect label={tr("Message")} value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}>
          <option value="">{tr("All messages")}</option>
          {(Object.keys(KIND_LABEL) as WhatsAppLogKind[]).map((k) => (
            <option key={k} value={k}>{tr(KIND_LABEL[k])}</option>
          ))}
        </FilterSelect>
      </FilterBar>
      <DataTable
        columns={columns}
        data={data?.items ?? []}
        isLoading={log.isLoading}
        noun="messages"
        emptyMessage={tr("No messages yet. They appear here after the first reminder time passes.")}
        columnsKey="whatsapp-log"
        serverPagination={{ page, pageSize: PAGE_SIZE, total: data?.total ?? 0, onPageChange: setPage }}
      />
    </div>
  );
};
