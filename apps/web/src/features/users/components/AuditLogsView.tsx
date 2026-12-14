import React, { useState, useEffect, useMemo, useCallback } from "react";
import { ShieldCheck, Search, Download, RefreshCw, Clock, X } from "lucide-react";
import { Badge, Button, Card, DataTable, EmptyState, FilterSelect, FormDialog, Input, type ColumnDef, formatInstantDateTime } from "@biometric/ui";
import { type AuditLogItem } from "@biometric/shared";
import { usersApi } from "../services/users.service";
import { localToday } from "@/lib/local-date";
import {
  AUDIT_CATEGORIES,
  ROLE_LABELS,
  actionLabel,
  categoryOf,
  detailRows,
  targetName,
  type AuditCategory,
} from "../lib/audit-labels";
import { tr } from "@/i18n";

interface AuditLogsViewProps {
  onBackToSettings?: () => void;
}

const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

export const AuditLogsView: React.FC<AuditLogsViewProps> = () => {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState<"ALL" | AuditCategory>("ALL");
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  const loadLogs = useCallback(async () => {
    setIsLoading(true);
    setFailed(false);
    try {
      setLogs(await usersApi.getAuditLogs());
    } catch {
      setLogs([]);
      setFailed(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (category !== "ALL" && categoryOf(log) !== category) return false;
      if (!q) return true;
      return (
        tr(actionLabel(log.action)).toLowerCase().includes(q) ||
        (log.username ?? "").toLowerCase().includes(q) ||
        (targetName(log) ?? "").toLowerCase().includes(q) ||
        (log.ipAddress ?? "").toLowerCase().includes(q)
      );
    });
  }, [logs, category, searchQuery]);

  const exportCsv = () => {
    if (filtered.length === 0) return;
    const rows = [
      ["When", "Who", "Role", "What happened", "About", "From"].map((h) => tr(h)),
      ...filtered.map((l) => [
        new Date(l.createdAt).toISOString(),
        l.username || "System",
        ROLE_LABELS[String(l.userRole)] ?? l.userRole ?? "",
        tr(actionLabel(l.action)),
        targetName(l) ?? "",
        l.ipAddress ?? "",
      ]),
    ];
    const csv = "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `activity_log_${localToday()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<ColumnDef<AuditLogItem>[]>(
    () => [
      {
        id: "when",
        header: tr("When"),
        accessorFn: (l) => l.createdAt,
        cell: ({ row }) => (
          <div className="flex items-center gap-2 whitespace-nowrap text-xs font-medium text-ink-2">
            <Clock className="h-3.5 w-3.5 shrink-0 text-ink-3" />
            {formatInstantDateTime(row.original.createdAt)}
          </div>
        ),
      },
      {
        id: "who",
        header: tr("Who"),
        accessorFn: (l) => l.username ?? "",
        cell: ({ row }) => (
          <div>
            <span className="block text-sm font-semibold text-ink">{row.original.username || tr("System")}</span>
            {row.original.userRole ? (
              <span className="text-[11px] text-ink-3">{ROLE_LABELS[String(row.original.userRole)] ?? row.original.userRole}</span>
            ) : (
              <span className="text-[11px] text-ink-3">{tr("Automatic")}</span>
            )}
          </div>
        ),
      },
      {
        id: "what",
        header: tr("What happened"),
        accessorFn: (l) => tr(actionLabel(l.action)),
        cell: ({ row }) => {
          const name = targetName(row.original);
          return (
            <div>
              <span className="block text-sm font-medium text-ink">{tr(actionLabel(row.original.action))}</span>
              {name && <span className="text-xs text-ink-2">{name}</span>}
            </div>
          );
        },
      },
      {
        id: "type",
        header: tr("Area"),
        accessorFn: (l) => categoryOf(l),
        cell: ({ row }) => (
          <Badge variant="neutral" size="sm">
            {tr(AUDIT_CATEGORIES.find((c) => c.id === categoryOf(row.original))?.label ?? "Other")}
          </Badge>
        ),
      },
      {
        id: "from",
        header: tr("From"),
        accessorFn: (l) => l.ipAddress ?? "",
        cell: ({ row }) => <span className="whitespace-nowrap text-xs text-ink-2">{row.original.ipAddress || tr("The system")}</span>,
      },
      {
        id: "details",
        header: "",
        enableSorting: false,
        cell: ({ row }) =>
          detailRows(row.original.details).length > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setSelectedLog(row.original)} className="text-xs">
              {tr("Details")}
            </Button>
          ) : null,
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="flex flex-col items-stretch justify-between gap-3 md:flex-row md:items-center">
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-ink-3" />
            <Input
              placeholder={tr("Search by person, action or name...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="ps-9 pe-8 text-xs"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery("")} aria-label={tr("Clear search")} className="absolute end-3 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 self-end md:self-auto">
            <FilterSelect label={tr("Area")} value={category} onChange={(e) => setCategory(e.target.value as "ALL" | AuditCategory)}>
              {AUDIT_CATEGORIES.map((cat) => {
                const count = cat.id === "ALL" ? logs.length : logs.filter((l) => categoryOf(l) === cat.id).length;
                return (
                  <option key={cat.id} value={cat.id} disabled={cat.id !== "ALL" && count === 0}>
                    {tr(cat.label)} ({count})
                  </option>
                );
              })}
            </FilterSelect>
            <Button variant="outline" size="sm" onClick={loadLogs} isLoading={isLoading} className="gap-1.5 text-xs">
              <RefreshCw className="h-3.5 w-3.5" />
              {tr("Refresh")}
            </Button>
            <Button variant="secondary" size="sm" onClick={exportCsv} disabled={filtered.length === 0} className="gap-1.5 text-xs">
              <Download className="h-3.5 w-3.5" />
              {tr("Export CSV")}
            </Button>
          </div>
        </div>

      </Card>

      {failed ? (
        <Card>
          <EmptyState
            icon={ShieldCheck}
            title={tr("Could not load the activity log")}
            description={tr("Check your connection and try again.")}
            action={<Button size="sm" variant="outline" onClick={loadLogs}>{tr("Try again")}</Button>}
          />
        </Card>
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          pageSize={25}
          emptyMessage={logs.length === 0 && !isLoading ? tr("Nothing has been recorded yet.") : tr("No events match. Clear the search or pick another area.")}
        />
      )}

      {selectedLog && (
        <FormDialog
          open
          onOpenChange={() => setSelectedLog(null)}
          size="md"
          title={tr(actionLabel(selectedLog.action))}
          description={`${selectedLog.username || tr("System")} · ${formatInstantDateTime(selectedLog.createdAt)}`}
          cancelLabel={tr("Close")}
        >
          <dl className="my-2 divide-y divide-line rounded-xl border border-line text-sm">
            {detailRows(selectedLog.details).map((r) => (
              <div key={r.label} className="flex items-start justify-between gap-4 px-3 py-2">
                <dt className="text-ink-3">{tr(r.label)}</dt>
                <dd className="break-all text-end font-medium text-ink">{r.value}</dd>
              </div>
            ))}
          </dl>
        </FormDialog>
      )}
    </div>
  );
};
