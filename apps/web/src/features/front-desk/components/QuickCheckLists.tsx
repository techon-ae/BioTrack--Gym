import React, { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { DataTable, StatusBadge, ToggleGroup, ToggleGroupItem, type ColumnDef } from "@biometric/ui";
import { daysLeft, SUBSCRIPTION_STATUS_LABEL, toCents } from "@biometric/shared";
import { membershipsApi, type MembershipRow } from "@/features/memberships/services/memberships.service";
import { tr } from "@/i18n";
import { QUICK_TABS, quickFilters, useQuickCounts, type QuickTabId } from "../hooks/useQuickCheck";

const PAGE_SIZE = 25;

interface QuickCheckListsProps {
  onPick: (m: MembershipRow) => void;
}

/** The front-desk lists: who ends soon, who expired, who owes, who is on hold. A row opens that member. */
export const QuickCheckLists: React.FC<QuickCheckListsProps> = ({ onPick }) => {
  const [tab, setTab] = useState<QuickTabId>("week");
  const [page, setPage] = useState(1);
  const counts = useQuickCounts();
  const query = useQuery({
    queryKey: ["memberships", "quick-list", tab, page],
    queryFn: () => membershipsApi.list(quickFilters(tab), page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
  const today = query.data?.today ?? new Date().toISOString().slice(0, 10);

  const columns = useMemo<ColumnDef<MembershipRow, unknown>[]>(
    () => [
      {
        id: "member",
        header: tr("Member"),
        cell: ({ row }) => (
          <span>
            <span className="font-medium text-ink">{row.original.memberName}</span>
            <span className="block text-xs text-ink-3">{[row.original.memberCode, row.original.memberPhone].filter(Boolean).join(" . ")}</span>
          </span>
        ),
      },
      { accessorKey: "planName", header: tr("Plan") },
      {
        id: "end",
        header: tr("Ends"),
        cell: ({ row }) => {
          const m = row.original;
          const left = daysLeft(m.endDate, today);
          return (
            <span>
              {m.endDate}
              {m.status === "ACTIVE" && <span className={`block text-xs ${left <= 7 ? "text-bad" : "text-ink-3"}`}>{tr("{left} days left", { left })}</span>}
            </span>
          );
        },
      },
      {
        id: "owed",
        header: tr("Owed"),
        cell: ({ row }) => {
          const owed = toCents(row.original.totalAmount) - toCents(row.original.paidAmount);
          if (owed <= 0) return <span className="text-ink-3">-</span>;
          const due = row.original.nextDueDate;
          return (
            <span className="text-bad">
              {(owed / 100).toFixed(2)}
              {due && <span className="block text-xs">{tr("Due {date}", { date: due })}</span>}
            </span>
          );
        },
      },
      { id: "status", header: tr("Status"), cell: ({ row }) => <StatusBadge status={row.original.status} label={tr(SUBSCRIPTION_STATUS_LABEL[row.original.status])} /> },
    ],
    [today]
  );

  return (
    <div className="min-w-0 space-y-3">
      <ToggleGroup variant="segmented" type="single" value={tab} onValueChange={(v: string) => { if (v) { setTab(v as QuickTabId); setPage(1); } }} className="flex-wrap">
        {QUICK_TABS.map((t) => (
          <ToggleGroupItem key={t.id} value={t.id}>
            {tr(t.label)}
            {counts[t.id] !== undefined && <span className="ms-1.5 opacity-70">{counts[t.id]}</span>}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <DataTable
        columns={columns}
        data={query.data?.items ?? []}
        isLoading={query.isLoading}
        noun="membership"
        emptyMessage={tr("Nobody in this list.")}
        columnsKey="quick-check"
        onRowClick={onPick}
        serverPagination={{ page, pageSize: PAGE_SIZE, total: query.data?.total ?? 0, onPageChange: setPage }}
      />
    </div>
  );
};
