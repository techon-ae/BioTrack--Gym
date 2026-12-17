import React, { useEffect, useMemo, useState } from "react";
import { useUiStore } from "@/stores/useUiStore";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Banknote, FileDown, Mail, MessageCircle, Pencil, Plus, Printer, Trash2, Wallet } from "lucide-react";
import {
  Button, DataTable, DatePicker, FilterBar, FilterSelect, RowMenu, SearchField, StatCard, StatusBadge, toast,
  type ColumnDef, type RowMenuItem,
} from "@biometric/ui";
import type { CanFn } from "@/features/auth/lib/permissions";
import { errorMessage } from "@/lib/error-message";
import { paymentsApi, type PaymentFilters, type PaymentRow } from "../services/payments.service";
import { shareByEmail, shareByWhatsApp } from "../lib/share-receipt";
import { DeletePaymentDialog, PaymentFormDialog } from "./PaymentDialogs";
import { tr } from "@/i18n";

const PAGE_SIZE = 50;
const EMPTY: PaymentFilters = { search: "", from: "", to: "", methodId: "", branchId: "", voided: false };

interface PaymentsViewProps {
  can: CanFn;
  branches: { id: string; name: string }[];
}

/** Money received: totals per method, filters, add, correct, delete, print, Excel and sharing. */
export const PaymentsView: React.FC<PaymentsViewProps> = ({ can, branches }) => {
  const [filters, setFilterState] = useState<PaymentFilters>(EMPTY);
  const [page, setPage] = useState(1);
  const setFilters = (patch: Partial<PaymentFilters>) => {
    setFilterState((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  const [editing, setEditing] = useState<"new" | PaymentRow | null>(null);
  const pendingAction = useUiStore((s) => s.pendingAction);
  useEffect(() => {
    if (pendingAction !== "add-payment") return;
    useUiStore.getState().setPendingAction(null);
    setEditing("new");
  }, [pendingAction]);
  const [deleting, setDeleting] = useState<PaymentRow | null>(null);

  const list = useQuery({
    queryKey: ["payments", "list", filters, page],
    queryFn: () => paymentsApi.list(filters, page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
  const methods = useQuery({ queryKey: ["payments", "methods"], queryFn: paymentsApi.methods });
  const currency = list.data?.currency ?? "";
  const canUpdate = can("payments", "update");
  const canDelete = can("payments", "delete");
  const filtered = Object.values(filters).some(Boolean);

  const columns = useMemo<ColumnDef<PaymentRow, unknown>[]>(() => {
    const menu = (p: PaymentRow): RowMenuItem[] => {
      const items: RowMenuItem[] = [];
      if (p.voidedAt) return items;
      if (canUpdate) items.push({ label: tr("Edit"), icon: Pencil, onSelect: () => setEditing(p) });
      items.push({ label: tr("Share by email"), icon: Mail, onSelect: () => shareByEmail(p, currency) });
      items.push({ label: tr("Share by WhatsApp"), icon: MessageCircle, onSelect: () => shareByWhatsApp(p, currency) });
      if (canDelete) items.push({ label: tr("Delete"), icon: Trash2, tone: "danger", separated: true, onSelect: () => setDeleting(p) });
      return items;
    };
    return [
      { accessorKey: "paidOn", header: tr("Date") },
      { id: "invoice", header: tr("No."), meta: { label: tr("Invoice number") }, cell: ({ row }) => row.original.invoiceNumber ?? "" },
      {
        id: "member",
        header: tr("Member"),
        cell: ({ row }) => (
          <span>
            <span className="font-medium text-ink">{row.original.memberName ?? ""}</span>
            <span className="block text-xs text-ink-3">{row.original.memberCode}</span>
          </span>
        ),
      },
      { id: "plan", header: tr("Plan"), cell: ({ row }) => row.original.planName ?? "" },
      { accessorKey: "method", header: tr("Method") },
      { id: "reference", header: tr("Reference"), cell: ({ row }) => row.original.reference ?? "" },
      { id: "branch", header: tr("Branch"), cell: ({ row }) => row.original.branchName },
      { id: "by", header: tr("Received by"), cell: ({ row }) => row.original.receivedBy ?? "" },
      {
        id: "amount",
        header: tr("Amount"),
        cell: ({ row }) =>
          row.original.voidedAt ? (
            <span title={row.original.voidReason ?? undefined}>
              <span className="line-through text-ink-3">{row.original.amount}</span>{" "}
              <StatusBadge status="CANCELLED" label={tr("Deleted")} />
            </span>
          ) : (
            <span className="font-semibold text-ink">{row.original.amount}</span>
          ),
      },
      {
        id: "actions",
        header: "",
        enableHiding: false,
        cell: ({ row }) =>
          row.original.voidedAt ? null : (
            <RowMenu items={menu(row.original)} label={tr("Actions for {name}", { name: row.original.memberName ?? "" })} />
          ),
      },
    ];
  }, [canUpdate, canDelete, currency]);

  const fail = (err: unknown) => toast.error(errorMessage(err, tr("Could not export.")));

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={tr("Received")} value={`${currency} ${list.data?.received ?? "0.00"}`} icon={Wallet} featured />
        {(list.data?.totals ?? []).map((t) => (
          <StatCard key={t.methodId} label={t.method} value={`${currency} ${t.total}`} hint={tr("{count} payments", { count: t.count })} icon={Banknote} />
        ))}
      </div>

      <FilterBar
        right={
          <>
            <Button variant="secondary" className="gap-1.5" onClick={() => paymentsApi.openPdf(filters).catch(fail)}>
              <Printer className="h-3.5 w-3.5" />
              {tr("Print / PDF")}
            </Button>
            <Button variant="secondary" className="gap-1.5" onClick={() => paymentsApi.exportExcel(filters).catch(fail)}>
              <FileDown className="h-3.5 w-3.5" />
              {tr("Excel")}
            </Button>
            {can("payments", "create") && (
              <Button variant="primary" className="gap-1.5" onClick={() => setEditing("new")}>
                <Plus className="h-3.5 w-3.5" />
                {tr("Add payment")}
              </Button>
            )}
          </>
        }
      >
        <SearchField value={filters.search} onValueChange={(v) => setFilters({ search: v })} placeholder={tr("Name, code or invoice number")} className="[&>input]:w-64" />
        <div className="w-40">
          <DatePicker value={filters.from} onChange={(v) => setFilters({ from: v })} placeholder={tr("From date")} />
        </div>
        <div className="w-40">
          <DatePicker value={filters.to} onChange={(v) => setFilters({ to: v })} placeholder={tr("To date")} />
        </div>
        <FilterSelect label={tr("Method")} value={filters.methodId} onChange={(e) => setFilters({ methodId: e.target.value })}>
          <option value="">{tr("All methods")}</option>
          {(methods.data ?? []).map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </FilterSelect>
        {branches.length > 1 && (
          <FilterSelect label={tr("Branch")} value={filters.branchId} onChange={(e) => setFilters({ branchId: e.target.value })}>
            <option value="">{tr("All branches")}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </FilterSelect>
        )}
        {canDelete && (
          <FilterSelect label={tr("Show")} value={filters.voided ? "all" : "kept"} onChange={(e) => setFilters({ voided: e.target.value === "all" })}>
            <option value="kept">{tr("Active payments")}</option>
            <option value="all">{tr("Active and deleted payments")}</option>
          </FilterSelect>
        )}
        {filtered && (
          <Button variant="ghost" size="sm" onClick={() => setFilters(EMPTY)}>
            {tr("Reset")}
          </Button>
        )}
      </FilterBar>

      <DataTable
        columns={columns}
        data={list.data?.items ?? []}
        isLoading={list.isLoading}
        noun="payment"
        emptyMessage={tr("No payments match.")}
        columnsKey="payments"
        serverPagination={{ page, pageSize: PAGE_SIZE, total: list.data?.total ?? 0, onPageChange: setPage }}
      />

      <PaymentFormDialog target={editing} methods={methods.data ?? []} today={list.data?.today ?? ""} currency={currency} onClose={() => setEditing(null)} />
      <DeletePaymentDialog row={deleting} currency={currency} onClose={() => setDeleting(null)} />
    </div>
  );
};
