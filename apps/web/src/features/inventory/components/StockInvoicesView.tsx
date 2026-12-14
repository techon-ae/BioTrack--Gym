import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, CheckCircle2, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Button, ConfirmDialog, DataTable, FilterBar, FilterSelect, FormDialog, Input, RowMenu, SearchField, StatusBadge,
  type ColumnDef, type RowMenuItem,
} from "@biometric/ui";
import { INVOICE_KIND_LABEL, INVOICE_STATUS_LABEL, STOCK_INVOICE_KINDS, type InvoiceStatus } from "@biometric/shared";
import type { SetupViewProps } from "@/features/gym-setup/components/setup-view-props";
import { useInventoryAction, useStockInvoiceList, useSuppliers } from "../hooks/useInventory";
import { stockInvoicesApi, type StockInvoiceRow } from "../services/inventory.service";
import { StockInvoiceDetailDialog } from "./StockInvoiceDetailDialog";
import { StockInvoiceDialog, type StockInvoiceTarget } from "./StockInvoiceDialog";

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
  const post = useInventoryAction(stockInvoicesApi.post, "Could not post the invoice.");
  const remove = useInventoryAction(stockInvoicesApi.remove, "Could not delete the invoice.");
  const doVoid = useInventoryAction((id: string) => stockInvoicesApi.void(id, reason.trim()), "Could not void the invoice.");
  const canUpdate = can("stock_invoices", "update");
  const canDelete = can("stock_invoices", "delete");

  /** Editing needs the lines, so the invoice is read first. */
  const edit = async (id: string) => setTarget({ edit: await queryClient.fetchQuery({ queryKey: ["inventory", "invoice", id], queryFn: () => stockInvoicesApi.detail(id), staleTime: 0 }) });

  const columns = useMemo<ColumnDef<StockInvoiceRow, unknown>[]>(() => {
    const menu = (i: StockInvoiceRow): RowMenuItem[] => {
      const items: RowMenuItem[] = [{ label: "View", icon: Eye, onSelect: () => setViewing(i.id) }];
      if (i.status === "DRAFT" && canUpdate) {
        items.push({ label: "Edit", icon: Pencil, onSelect: () => void edit(i.id) });
        items.push({ label: "Post (add stock)", icon: CheckCircle2, onSelect: () => post.mutate(i.id) });
      }
      if (i.status === "POSTED" && canUpdate) items.push({ label: "Void", icon: Ban, tone: "danger", separated: true, onSelect: () => { setReason(""); setVoiding(i); } });
      if (i.status === "DRAFT" && canDelete) items.push({ label: "Delete draft", icon: Trash2, tone: "danger", separated: true, onSelect: () => setDeleting(i) });
      return items;
    };
    return [
      { accessorKey: "number", header: "No.", cell: ({ row }) => <span className="font-medium text-ink">{row.original.number}</span> },
      { accessorKey: "invoiceDate", header: "Date" },
      { id: "kind", header: "Kind", cell: ({ row }) => INVOICE_KIND_LABEL[row.original.kind] },
      {
        id: "supplier",
        header: "Supplier",
        cell: ({ row }) => (
          <span>
            {row.original.supplierName ?? ""}
            {row.original.supplierRef && <span className="block text-xs text-ink-3">{row.original.supplierRef}</span>}
          </span>
        ),
      },
      { accessorKey: "branchName", header: "Branch" },
      { accessorKey: "linesCount", header: "Lines" },
      { accessorKey: "taxAmount", header: "Tax" },
      { accessorKey: "total", header: "Total" },
      { id: "status", header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} label={INVOICE_STATUS_LABEL[row.original.status]} tone={STATUS_TONE[row.original.status]} /> },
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
          can("stock_invoices", "create") && (
            <>
              <Button variant="secondary" className="gap-1.5" onClick={() => setTarget({ kind: "OPENING_STOCK" })}>
                <Plus className="w-3.5 h-3.5" />
                Opening stock
              </Button>
              <Button variant="primary" className="gap-1.5" onClick={() => setTarget({ kind: "PURCHASE" })}>
                <Plus className="w-3.5 h-3.5" />
                Purchase invoice
              </Button>
            </>
          )
        }
      >
        <SearchField value={f.search} onValueChange={(v) => list.setFilters({ search: v })} placeholder="Number, supplier or supplier invoice no." />
        <FilterSelect label="Kind" value={f.kind} onChange={(e) => list.setFilters({ kind: e.target.value as typeof f.kind })}>
          <option value="">All kinds</option>
          {STOCK_INVOICE_KINDS.map((k) => (
            <option key={k} value={k}>{INVOICE_KIND_LABEL[k]}</option>
          ))}
        </FilterSelect>
        <FilterSelect label="Status" value={f.status} onChange={(e) => list.setFilters({ status: e.target.value as typeof f.status })}>
          <option value="">Any status</option>
          {(["DRAFT", "POSTED", "VOID"] as const).map((s) => (
            <option key={s} value={s}>{INVOICE_STATUS_LABEL[s]}</option>
          ))}
        </FilterSelect>
        <FilterSelect label="Supplier" value={f.supplierId} onChange={(e) => list.setFilters({ supplierId: e.target.value })}>
          <option value="">All suppliers</option>
          {suppliers.items.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </FilterSelect>
        <FilterSelect label="Branch" value={f.branchId} onChange={(e) => list.setFilters({ branchId: e.target.value })}>
          <option value="">All branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </FilterSelect>
      </FilterBar>

      <DataTable
        columns={columns}
        data={list.data?.items ?? []}
        isLoading={list.isLoading}
        noun="invoice"
        emptyMessage="No invoices match."
        columnsKey="stock-invoices"
        onRowClick={(i) => setViewing(i.id)}
        serverPagination={{ page: list.page, pageSize: list.pageSize, total: list.data?.total ?? 0, onPageChange: list.setPage }}
      />

      <StockInvoiceDialog target={target} today={today()} branches={branches} onClose={() => setTarget(null)} />
      <StockInvoiceDetailDialog id={viewing} onClose={() => setViewing(null)} />

      <FormDialog
        open={voiding !== null}
        onOpenChange={(o) => !o && setVoiding(null)}
        title={`Void ${voiding?.number ?? ""}`}
        description="Its stock is taken back out. A voided invoice cannot be posted again."
        submitLabel="Void invoice"
        submitVariant="danger"
        isLoading={doVoid.isPending}
        onSubmit={(e) => {
          e.preventDefault();
          if (voiding) doVoid.mutate(voiding.id, { onSuccess: () => setVoiding(null) });
        }}
      >
        <Input label="Reason" placeholder="Optional" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
      </FormDialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete draft?"
        description={`Draft ${deleting?.number ?? ""} will be deleted.`}
        confirmLabel="Delete"
        variant="danger"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  );
};
