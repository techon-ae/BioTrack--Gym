import React, { useCallback, useMemo, useState } from "react";
import { Ban, Banknote, Eye, FileDown, FileText, Pause, Pencil, Play, Plus, Receipt, RefreshCw } from "lucide-react";
import {
  Button, DataTable, FilterBar, SearchField, StatusBadge, ToggleGroup, ToggleGroupItem, toast,
  type ColumnDef, type RowMenuItem, RowMenu,
} from "@biometric/ui";
import { daysLeft, EXPIRY_FILTERS, EXPIRY_FILTER_LABEL, SUBSCRIPTION_STATUS_LABEL, toCents, type ExpiryFilter } from "@biometric/shared";
import type { CanFn } from "@/features/auth/lib/permissions";
import { errorMessage } from "@/lib/error-message";
import { useMembershipAction, useMembershipList } from "../hooks/useMemberships";
import { membershipsApi, type MembershipRow } from "../services/memberships.service";
import { MembershipDialog, type MembershipDialogMode } from "./MembershipDialog";
import { PaymentDialog, ReasonDialog, type ReasonAction } from "./MembershipActionDialogs";
import { MembershipDetailDialog } from "./MembershipDetailDialog";
import { MembershipFiltersPopover } from "./MembershipFiltersPopover";

interface MembershipsViewProps {
  can: CanFn;
  branches: { id: string; name: string }[];
}

const owedCents = (m: MembershipRow) => toCents(m.totalAmount) - toCents(m.paidAmount);

function endText(m: MembershipRow, today: string) {
  if (m.status !== "ACTIVE" && m.status !== "PENDING") return m.endDate;
  const left = daysLeft(m.endDate, today);
  return (
    <span>
      {m.endDate}
      <span className={`block text-xs ${left <= 7 ? "text-danger" : "text-ink-3"}`}>{left === 1 ? "last day" : `${left} days left`}</span>
    </span>
  );
}

/** Memberships: expiry tabs with counts, advanced filter, sell, stop, activate, renew, pay, invoices, Excel. */
export const MembershipsView: React.FC<MembershipsViewProps> = ({ can, branches }) => {
  const list = useMembershipList();
  const today = list.data?.today ?? new Date().toISOString().slice(0, 10);
  const [dialog, setDialog] = useState<MembershipDialogMode | null>(null);
  const [reason, setReason] = useState<{ kind: ReasonAction; row: MembershipRow } | null>(null);
  const [paying, setPaying] = useState<MembershipRow | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const activate = useMembershipAction(membershipsApi.activate, "Could not activate it.");

  const canCreate = can("memberships", "create");
  const canUpdate = can("memberships", "update");
  const canDelete = can("memberships", "delete");

  const invoice = useCallback((id: string, size: "full" | "small") => {
    membershipsApi.openInvoice(id, size).catch((err) => toast.error(errorMessage(err, "Could not open the invoice.")));
  }, []);

  const menu = useCallback(
    (m: MembershipRow): RowMenuItem[] => {
      const open = m.status !== "CANCELLED";
      const items: RowMenuItem[] = [{ label: "Details and history", icon: Eye, onSelect: () => setViewing(m.id) }];
      if (canUpdate && open) items.push({ label: "Edit", icon: Pencil, onSelect: () => setDialog({ kind: "edit", row: m }) });
      if (canUpdate && m.status === "ACTIVE") items.push({ label: "Stop (freeze)", icon: Pause, onSelect: () => setReason({ kind: "stop", row: m }) });
      if (canUpdate && m.status === "STOPPED") items.push({ label: "Activate", icon: Play, onSelect: () => activate.mutate(m.id) });
      if (canCreate && open) items.push({ label: "Renew", icon: RefreshCw, onSelect: () => setDialog({ kind: "renew", row: m }) });
      if (canUpdate && open && owedCents(m) > 0) items.push({ label: "Take payment", icon: Banknote, onSelect: () => setPaying(m) });
      items.push({ label: "Invoice (A4)", icon: FileText, separated: true, onSelect: () => invoice(m.id, "full") });
      items.push({ label: "Receipt (small)", icon: Receipt, onSelect: () => invoice(m.id, "small") });
      if (canDelete && open) items.push({ label: "Cancel", icon: Ban, tone: "danger", separated: true, onSelect: () => setReason({ kind: "cancel", row: m }) });
      return items;
    },
    [canCreate, canUpdate, canDelete, activate, invoice]
  );

  const columns = useMemo<ColumnDef<MembershipRow, unknown>[]>(
    () => [
      { accessorKey: "invoiceNumber", header: "No.", meta: { label: "Invoice number" } },
      {
        id: "member",
        header: "Member",
        cell: ({ row }) => (
          <span>
            <span className="font-medium text-ink">{row.original.memberName}</span>
            <span className="block text-xs text-ink-3">{[row.original.memberCode, row.original.memberPhone].filter(Boolean).join(" . ")}</span>
          </span>
        ),
      },
      { accessorKey: "planName", header: "Plan" },
      { id: "branch", header: "Branch", cell: ({ row }) => row.original.branchName },
      { id: "trainer", header: "Trainer", cell: ({ row }) => row.original.trainerName ?? "" },
      { accessorKey: "startDate", header: "Start" },
      { id: "end", header: "End", cell: ({ row }) => endText(row.original, today) },
      { accessorKey: "totalAmount", header: "Price", meta: { label: "Final price" } },
      {
        id: "paid",
        header: "Paid",
        cell: ({ row }) => {
          const owed = owedCents(row.original);
          return owed > 0 ? <span className="text-danger">{row.original.paidAmount}</span> : row.original.paidAmount;
        },
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} label={SUBSCRIPTION_STATUS_LABEL[row.original.status]} />,
      },
      { id: "actions", header: "", enableHiding: false, cell: ({ row }) => <RowMenu items={menu(row.original)} label={`Actions for ${row.original.invoiceNumber}`} /> },
    ],
    [menu, today]
  );

  const counts = list.data?.counts;
  return (
    <div className="space-y-3">
      <FilterBar
        right={
          <>
            <MembershipFiltersPopover filters={list.filters} onChange={list.setFilters} branches={branches} />
            <Button
              variant="secondary"
              className="gap-1.5"
              onClick={() => membershipsApi.exportExcel(list.filters).catch((err) => toast.error(errorMessage(err, "Could not export.")))}
            >
              <FileDown className="w-3.5 h-3.5" />
              Excel
            </Button>
            {canCreate && (
              <Button variant="primary" className="gap-1.5" onClick={() => setDialog({ kind: "new" })}>
                <Plus className="w-3.5 h-3.5" />
                Sell membership
              </Button>
            )}
          </>
        }
      >
        <ToggleGroup type="single" value={list.filters.expiry} onValueChange={(v: string) => v && list.setFilters({ expiry: v as ExpiryFilter })}>
          {EXPIRY_FILTERS.map((e) => (
            <ToggleGroupItem key={e} value={e}>
              {EXPIRY_FILTER_LABEL[e]}
              {counts && <span className="ml-1.5 text-xs opacity-70">{counts[e]}</span>}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <SearchField value={list.filters.search} onValueChange={(v) => list.setFilters({ search: v })} placeholder="Name, code, phone or number" />
      </FilterBar>

      <DataTable
        columns={columns}
        data={list.data?.items ?? []}
        isLoading={list.isLoading}
        noun="membership"
        emptyMessage="No memberships match."
        columnsKey="memberships"
        onRowClick={(m) => setViewing(m.id)}
        serverPagination={{ page: list.page, pageSize: list.pageSize, total: list.data?.total ?? 0, onPageChange: list.setPage }}
      />

      <MembershipDialog mode={dialog} today={today} onClose={() => setDialog(null)} />
      <ReasonDialog action={reason} onClose={() => setReason(null)} />
      <PaymentDialog row={paying} onClose={() => setPaying(null)} />
      <MembershipDetailDialog id={viewing} onClose={() => setViewing(null)} />
    </div>
  );
};
