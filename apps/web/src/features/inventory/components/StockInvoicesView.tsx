import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, Banknote, CheckCircle2, ClipboardList, Eye, FileDown, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import {
  Button, ConfirmDialog, DataTable, FilterBar, FilterSelect, FormDialog, Input, RowMenu, SearchField, StatCard, StatusBadge, toast,
  type ColumnDef, type RowMenuItem,
} from "@biometric/ui";
import { INVOICE_KIND_LABEL, INVOICE_STATUS_LABEL, STOCK_INVOICE_KINDS, type InvoiceStatus } from "@biometric/shared";
import type { SetupViewProps } from "@/features/gym-setup/components/setup-view-props";
import { useInventoryAction, useStockInvoiceList, useSuppliers } from "../hooks/useInventory";
import { stockInvoicesApi, type StockInvoiceRow } from "../services/inventory.service";
import { StockInvoiceDetailDialog } from "./StockInvoiceDetailDialog";
import { StockInvoiceDialog, type StockInvoiceTarget } from "./StockInvoiceDialog";
import { tr } from "@/i18n";
import { errorMessage } from "@/lib/error-message";
import { useSaleSettings } from "@/features/sales/hooks/useSales";
import { SupplierPaymentDialog } from "./SupplierPaymentDialog";

const STATUS_TONE: Record<InvoiceStatus, "warning" | "success" | "danger"> = { DRAFT: "warning", POSTED: "success", VOID: "danger" };
const today = () => new Date().toISOString().slice(0, 10);

/** Purchase and opening-stock invoices: enter, post (adds stock), void (takes it back). */
export const StockInvoicesView: React.FC<SetupViewProps> = ({ can, branches }) => {
  const list = useStockInvoiceList();
  const suppliers = useSuppliers();
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<StockInvoiceTarget | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [voiding, setVoiding] = useState<StockInvoiceRow | null>(null);
  const [reason, setReason] = useState("");
  const [deleting, setDeleting] = useState<StockInvoiceRow | null>(null);
  const [paying, setPaying] = useState<StockInvoiceRow | null>(null);
  const currency = useSaleSettings().data?.currency ?? "";
  const post = useInventoryAction(stockInvoicesApi.post, "Could not post the invoice.");
  const remove = useInventoryAction(stockInvoicesApi.remove, "Could not delete the invoice.");
  const doVoid = useInventoryAction((id: string) => stockInvoicesApi.void(id, reason.trim()), "Could not void the invoice.");
  const canUpdate = can("stock_invoices", "update");
  const canDelete = can("stock_invoices", "delete");

  /** Editing needs the lines, so the invoice is read first. */
  const edit = async (id: string) => setTarget({ edit: await queryClient.fetchQuery({ queryKey: ["inventory", "invoice", id], queryFn: () => stockInvoicesApi.detail(id), staleTime: 0 }) });

  const columns = useMemo<ColumnDef<StockInvoiceRow, unknown>[]>(() => {
    const menu = (i: StockInvoiceRow): RowMenuItem[] => {
      const items: RowMenuItem[] = [{ label: tr("View"), icon: Eye, onSelect: () => setViewing(i.id) }];
      if (i.status === "DRAFT" && canUpdate) {
        items.push({ label: tr("Edit"), icon: Pencil, onSelect: () => void edit(i.id) });
        items.push({ label: tr("Post (add stock)"), icon: CheckCircle2, onSelect: () => post.mutate(i.id) });
      }
      if (i.kind === "PURCHASE" && i.status === "POSTED" && canUpdate && Number(i.balance) > 0) {
        items.push({ label: tr("Pay supplier"), icon: Banknote, onSelect: () => setPaying(i) });
      }
      if (i.status === "POSTED" && canUpdate) items.push({ label: tr("Void"), icon: Ban, tone: "danger", separated: true, onSelect: () => { setReason(""); setVoiding(i); } });
      if (i.status === "DRAFT" && canDelete) items.push({ label: tr("Delete draft"), icon: Trash2, tone: "danger", separated: true, onSelect: () => setDeleting(i) });
      return items;
    };
    return [
      { accessorKey: "number", header: tr("No."), cell: ({ row }) => <span className="font-medium text-ink">{row.original.number}</span> },
      { accessorKey: "invoiceDate", header: tr("Date") },
      { id: "kind", header: tr("Kind"), cell: ({ row }) => tr(INVOICE_KIND_LABEL[row.original.kind]) },
      {
        id: "supplier",
        header: tr("Supplier"),
        cell: ({ row }) => (
          <span>
            {row.original.supplierName ?? ""}
            {row.original.supplierRef && <span className="block text-xs text-ink-3">{row.original.supplierRef}</span>}
          </span>
        ),
      },
      { accessorKey: "branchName", header: tr("Branch") },
      { accessorKey: "linesCount", header: tr("Lines") },
      { accessorKey: "taxAmount", header: tr("Tax") },
      { accessorKey: "total", header: tr("Total") },
      { id: "paid", header: tr("Paid"), cell: ({ row }) => (row.original.kind === "PURCHASE" ? row.original.paid : "") },
      {
        id: "balance",
        header: tr("Balance"),
        cell: ({ row }) => (Number(row.original.balance) > 0 ? <span className="font-medium text-bad">{row.original.balance}</span> : row.original.kind === "PURCHASE" && row.original.status === "POSTED" ? tr("Paid") : ""),
      },
      { id: "status", header: tr("Status"), cell: ({ row }) => <StatusBadge status={row.original.status} label={tr(INVOICE_STATUS_LABEL[row.original.status])} tone={STATUS_TONE[row.original.status]} /> },
      { id: "actions", header: "", enableHiding: false, cell: ({ row }) => <RowMenu items={menu(row.original)} label={`Actions for ${row.original.number}`} /> },
    ];
    // edit only reads the query client, which is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canUpdate, canDelete, post]);

  const f = list.filters;
  return (
    <div className="space-y-3">
      <FilterBar
        right={
          <>
            <Button
              variant="secondary"
              className="gap-1.5"
              onClick={() => stockInvoicesApi.exportExcel(list.filters).catch((err) => toast.error(errorMessage(err, tr("Could not export."))))}
            >
              <FileDown className="w-3.5 h-3.5" />
              {tr("Excel")}
            </Button>
          {can("stock_invoices", "create") && (
            <>
              <Button variant="secondary" className="gap-1.5" onClick={() => setTarget({ kind: "OPENING_STOCK" })}>
                <Plus className="w-3.5 h-3.5" />
                {tr("Opening stock")}
              </Button>
              <Button variant="primary" className="gap-1.5" onClick={() => setTarget({ kind: "PURCHASE" })}>
                <Plus className="w-3.5 h-3.5" />
                {tr("Purchase invoice")}
              </Button>
            </>
          )}
          </>
        }
      >
        <SearchField value={f.search} onValueChange={(v) => list.setFilters({ search: v })} placeholder={tr("Number, supplier or supplier invoice no.")} />
        <FilterSelect label={tr("Kind")} value={f.kind} onChange={(e) => list.setFilters({ kind: e.target.value as typeof f.kind })}>
          <option value="">{tr("All kinds")}</option>
          {STOCK_INVOICE_KINDS.map((k) => (
            <option key={k} value={k}>{tr(INVOICE_KIND_LABEL[k])}</option>
          ))}
        </FilterSelect>
        <FilterSelect label={tr("Status")} value={f.status} onChange={(e) => list.setFilters({ status: e.target.value as typeof f.status })}>
          <option value="">{tr("Any status")}</option>
          {(["DRAFT", "POSTED", "VOID"] as const).map((s) => (
            <option key={s} value={s}>{tr(INVOICE_STATUS_LABEL[s])}</option>
          ))}
        </FilterSelect>
        <FilterSelect label={tr("Supplier")} value={f.supplierId} onChange={(e) => list.setFilters({ supplierId: e.target.value })}>
          <option value="">{tr("All suppliers")}</option>
          {suppliers.items.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </FilterSelect>
        {branches.length > 1 && (
          <FilterSelect label={tr("Branch")} value={f.branchId} onChange={(e) => list.setFilters({ branchId: e.target.value })}>
            <option value="">{tr("All branches")}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </FilterSelect>
        )}
      </FilterBar>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label={tr("Total invoices")} value={list.data?.summary.invoices ?? 0} icon={ClipboardList} />
        <StatCard label={tr("Confirmed")} value={list.data?.summary.posted ?? 0} hint={tr("Posted, stock added")} icon={CheckCircle2} />
        <StatCard label={tr("Total value")} value={`${currency} ${list.data?.summary.postedValue ?? "0.00"}`} hint={tr("Confirmed invoices")} icon={Wallet} featured />
      </div>

      <DataTable
        columns={columns}
        data={list.data?.items ?? []}
        isLoading={list.isLoading}
        noun="invoice"
        emptyMessage={tr("No invoices match.")}
        columnsKey="stock-invoices"
        onRowClick={(i) => setViewing(i.id)}
        serverPagination={{ page: list.page, pageSize: list.pageSize, total: list.data?.total ?? 0, onPageChange: list.setPage }}
      />

      <StockInvoiceDialog target={target} today={today()} branches={branches} onClose={() => setTarget(null)} />
      <StockInvoiceDetailDialog id={viewing} onClose={() => setViewing(null)} />
      <SupplierPaymentDialog row={paying} currency={currency} onClose={() => setPaying(null)} />

      <FormDialog
        open={voiding !== null}
        onOpenChange={(o) => !o && setVoiding(null)}
        title={tr("Void {number}", { number: voiding?.number })}
        description={tr("Its stock is taken back out. A voided invoice cannot be posted again.")}
        submitLabel={tr("Void invoice")}
        submitVariant="danger"
        isLoading={doVoid.isPending}
        onSubmit={(e) => {
          e.preventDefault();
          if (voiding) doVoid.mutate(voiding.id, { onSuccess: () => setVoiding(null) });
        }}
      >
        <Input label={tr("Reason")} placeholder={tr("Optional")} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
      </FormDialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={tr("Delete draft?")}
        description={tr("Draft {number} will be deleted.", { number: deleting?.number })}
        confirmLabel={tr("Delete")}
        variant="danger"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  );
};
