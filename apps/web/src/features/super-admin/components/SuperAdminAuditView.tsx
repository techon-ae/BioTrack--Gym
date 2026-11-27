import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, FilterBar, SearchField, formatInstantDateTime, type ColumnDef } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { actionLabel, targetName } from "../../users/lib/audit-labels";
import { superAdminApi, superAdminKeys, type PlatformAuditLog } from "../services/super-admin.service";

const who = (log: PlatformAuditLog) => (log.superAdminName ? `${log.superAdminName} (super admin)` : (log.username ?? "System"));

/** The platform's real activity: the latest 200 events of every company and of the console. */
export const SuperAdminAuditView: React.FC = () => {
  const query = useQuery({ queryKey: superAdminKeys.audit, queryFn: superAdminApi.getAuditLogs });
  const [search, setSearch] = useState("");
  const logs = useMemo(() => query.data ?? [], [query.data]);
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter(
      (l) => !q || [actionLabel(l.action), who(l), l.companyName ?? "", targetName(l) ?? "", l.ipAddress ?? ""].some((v) => v.toLowerCase().includes(q))
    );
  }, [logs, search]);

  const columns = useMemo<ColumnDef<PlatformAuditLog>[]>(
    () => [
      {
        accessorKey: "createdAt",
        header: "When",
        cell: ({ row }) => <span className="whitespace-nowrap text-xs text-ink-2">{formatInstantDateTime(row.original.createdAt)}</span>,
      },
      { id: "who", header: "Who", accessorFn: who, cell: ({ row }) => <span className="text-sm text-ink">{who(row.original)}</span> },
      {
        accessorKey: "action",
        header: "What happened",
        cell: ({ row }) => (
          <div>
            <span className="block text-sm font-medium text-ink">{actionLabel(row.original.action)}</span>
            {targetName(row.original) && <span className="text-[11px] text-ink-3">{targetName(row.original)}</span>}
          </div>
        ),
      },
      {
        accessorKey: "companyName",
        header: "Company",
        cell: ({ row }) => <span className="text-xs text-ink-2">{row.original.companyName ?? "-"}</span>,
      },
      {
        accessorKey: "ipAddress",
        header: "From",
        cell: ({ row }) => <span className="font-mono text-[11px] text-ink-3">{row.original.ipAddress ?? "-"}</span>,
      },
    ],
    []
  );

  if (query.isError) {
    return (
      <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        {errorMessage(query.error, "Could not load the activity log.")}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <FilterBar right={<SearchField value={search} onValueChange={setSearch} placeholder="Search person, action, company..." />}>
        <span className="text-sm text-ink-2">
          {visible.length} {visible.length === 1 ? "event" : "events"}
        </span>
      </FilterBar>
      <DataTable
        columns={columns}
        data={visible}
        pageSize={15}
        noun="events"
        isLoading={query.isLoading}
        emptyMessage={logs.length ? "No event matches the search." : "Nothing has happened yet."}
      />
    </div>
  );
};
