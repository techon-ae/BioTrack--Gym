import React, { useMemo } from "react";
import { Badge, DataTable, FormField, Select, type ColumnDef, formatInstantDateTime } from "@biometric/ui";
import type { AlertLogItem } from "@biometric/shared";
import { useAlertLogs } from "../hooks/useAlerts";

const TYPE_LABEL: Record<AlertLogItem["alertType"], string> = {
  LATE: "Late",
  EARLY_LEAVE: "Early leave",
  ABSENCE: "Absence",
};

const STATUS_VARIANT = { SENT: "success", FAILED: "danger", PENDING: "warning" } as const;

export const AlertLogTable: React.FC = () => {
  const { logs, status, alertType, setStatus, setAlertType, pagination } = useAlertLogs();

  const columns = useMemo<ColumnDef<AlertLogItem>[]>(
    () => [
      {
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-slate-900">{row.original.employeeName}</div>
            <div className="text-[11px] text-slate-500">{row.original.employeeCode}</div>
          </div>
        ),
      },
      { header: "Type", cell: ({ row }) => TYPE_LABEL[row.original.alertType] },
      {
        header: "Period",
        cell: ({ row }) => `${row.original.periodStart} to ${row.original.periodEnd}`,
      },
      {
        header: "Found / limit",
        cell: ({ row }) => `${row.original.countFound} / ${row.original.limitValue}`,
      },
      {
        header: "Status",
        cell: ({ row }) => (
          <div>
            <Badge variant={STATUS_VARIANT[row.original.status]}>{row.original.status}</Badge>
            {row.original.error && (
              <div className="text-[11px] text-rose-600 mt-1 max-w-xs">{row.original.error}</div>
            )}
          </div>
        ),
      },
      {
        header: "Sent to",
        cell: ({ row }) => (
          <span className="text-[11px] text-slate-600">
            {row.original.recipientEmails.join(", ") || "-"}
          </span>
        ),
      },
      {
        header: "Created",
        cell: ({ row }) => formatInstantDateTime(row.original.createdAt, { seconds: true }),
      },
    ],
    []
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <FormField label="Status" htmlFor="alert-log-status" className="w-40">
          <Select
            id="alert-log-status"
            value={status ?? ""}
            onChange={(e) => setStatus((e.target.value || undefined) as typeof status)}
          >
            <option value="">All</option>
            <option value="SENT">Sent</option>
            <option value="FAILED">Failed</option>
            <option value="PENDING">Pending</option>
          </Select>
        </FormField>
        <FormField label="Type" htmlFor="alert-log-type" className="w-40">
          <Select
            id="alert-log-type"
            value={alertType ?? ""}
            onChange={(e) => setAlertType((e.target.value || undefined) as typeof alertType)}
          >
            <option value="">All</option>
            <option value="LATE">Late</option>
            <option value="EARLY_LEAVE">Early leave</option>
            <option value="ABSENCE">Absence</option>
          </Select>
        </FormField>
      </div>
      <DataTable
        columns={columns}
        data={logs}
        serverPagination={pagination}
        emptyMessage="No alerts yet. They appear here when someone passes a limit on the sending day."
      />
    </div>
  );
};
