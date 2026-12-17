import React, { useMemo, useState } from "react";
import { Ban, Banknote, FileDown, FileText, Pencil, Printer, Receipt, Wallet } from "lucide-react";
import { Button, DataTable, DatePicker, FilterBar, FilterSelect, RowMenu, SearchField, StatCard, StatusBadge, ToggleGroup, ToggleGroupItem, toast, type ColumnDef, type RowMenuItem } from "@biometric/ui";
import { SALE_PAY_STATUS_LABEL } from "@biometric/shared";
import type { SetupViewProps } from "@/features/gym-setup/components/setup-view-props";
import { errorMessage } from "@/lib/error-message";
import { tr } from "@/i18n";
import { EMPTY_SALE_FILTERS, useSaleList, useSaleSettings } from "../hooks/useSales";
import type { SaleRow, SaleStatus } from "../services/sales.service";
import { salesApi } from "../services/sales.service";
import { CancelSaleDialog, PaySaleDialog, SaleNotesDialog } from "./InvoiceDialogs";

const isoDay = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

/** Quick date ranges, worked out from the browser's calendar day. */
function rangeFor(key: string): { from: string; to: string } {
  const now = new Date();
  if (key === "today") return { from: isoDay(now), to: isoDay(now) };
  if (key === "week") {
    const start = new Date(now);
    start.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    return { from: isoDay(start), to: isoDay(now) };
  }
  if (key === "month") return { from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDay(now) };
  return { from: "", to: "" };
}

const STATUS_LABEL: Record<SaleStatus, string> = { ...SALE_PAY_STATUS_LABEL, VOID: "Cancelled" };
const STATUS_TONE = { PAID: "success", PARTIAL: "warning", UNPAID: "danger", VOID: "neutral" } as const;

/** Shop sales: totals, filters, receipts, payments on account, notes and cancelling. */
export const InvoicesView: React.FC<SetupViewProps> = ({ can, branches }) => {
  const { filters, setFilters, page, setPage, pageSize, data, isLoading } = useSaleList();
  const currency = useSaleSettings().data?.currency ?? "";
  const [range, setRange] = useState("");
  const [paying, setPaying] = useState<SaleRow | null>(null);
  const [editing, setEditing] = useState<SaleRow | null>(null);
  const [cancelling, setCancelling] = useState<SaleRow | null>(null);
  const canUpdate = can("invoices", "update");
  const canDelete = can("invoices", "delete");
  const filtered = JSON.stringify(filters) !== JSON.stringify(EMPTY_SALE_FILTERS);

  const columns = useMemo<ColumnDef<SaleRow, unknown>[]>(() => {
    const fail = (err: unknown) => toast.error(errorMessage(err, tr("Could not open the receipt.")));
    const menu = (s: SaleRow): RowMenuItem[] => {
      const items: RowMenuItem[] = [
        { label: tr("Receipt (A4)"), icon: FileText, onSelect: () => salesApi.openReceipt(s.id, "full").catch(fail) },
        { label: tr("Receipt (80 mm)"), icon: Printer, onSelect: () => salesApi.openReceipt(s.id, "small").catch(fail) },
      ];
      if (s.status === "VOID") return items;
      if (canUpdate && Number(s.balance) > 0) items.push({ label: tr("Take payment"), icon: Banknote, onSelect: () => setPaying(s) });
      if (canUpdate) items.push({ label: tr("Edit notes"), icon: Pencil, onSelect: () => setEditing(s) });
      if (canDelete) items.push({ label: tr("Cancel sale"), icon: Ban, tone: "danger", separated: true, onSelect: () => setCancelling(s) });
      return items;
    };
    return [
      { accessorKey: "invoiceDate", header: tr("Date") },
      { accessorKey: "number", header: tr("No.") },
      {
        id: "customer",
        header: tr("Customer"),
        cell: ({ row }) => (
          <span>
            <span className="font-medium text-ink">{row.original.memberName}</span>
            {row.original.memberCode && <span className="block text-xs text-ink-3">{row.original.memberCode}</span>}
          </span>
        ),
      },
      { id: "branch", header: tr("Branch"), cell: ({ row }) => row.original.branchName },
      { id: "items", header: tr("Items"), cell: ({ row }) => row.original.linesCount },
      { id: "total", header: tr("Total"), cell: ({ row }) => <span className="font-semibold text-ink">{row.original.total}</span> },
      { id: "paid", header: tr("Paid"), cell: ({ row }) => row.original.paid },
      { id: "balance", header: tr("Balance"), cell: ({ row }) => (Number(row.original.balance) > 0 ? <span className="text-bad">{row.original.balance}</span> : row.original.balance) },
      {
        id: "status",
        header: tr("Status"),
        cell: ({ row }) => <StatusBadge status={row.original.status} tone={STATUS_TONE[row.original.status]} label={tr(STATUS_LABEL[row.original.status])} />,
      },
      { id: "notes", header: tr("Notes"), cell: ({ row }) => row.original.notes ?? "" },
      {
        id: "actions",
        header: "",
        enableHiding: false,
        cell: ({ row }) => <RowMenu items={menu(row.original)} label={tr("Actions for {name}", { name: row.original.number })} />,
      },
    ];
  }, [canUpdate, canDelete]);

  const summary = data?.summary;
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={tr("Sales")} value={`${currency} ${summary?.sales ?? "0.00"}`} icon={Receipt} featured />
        <StatCard label={tr("Paid")} value={`${currency} ${summary?.paid ?? "0.00"}`} icon={Wallet} />
        <StatCard label={tr("Owing")} value={`${currency} ${summary?.owing ?? "0.00"}`} icon={Banknote} />
        <StatCard label={tr("Invoices")} value={`${summary?.count ?? 0}`} icon={FileText} />
      </div>

      <FilterBar
        right={
          <Button
            variant="secondary"
            className="gap-1.5"
            onClick={() => salesApi.exportExcel(filters).catch((err) => toast.error(errorMessage(err, tr("Could not export."))))}
          >
            <FileDown className="w-3.5 h-3.5" />
            {tr("Excel")}
          </Button>
        }
      >
        <SearchField value={filters.search} onValueChange={(v) => setFilters({ search: v })} placeholder={tr("Number, name or code")} className="[&>input]:w-60" />
        <ToggleGroup
          variant="segmented"
          type="single"
          value={range}
          onValueChange={(v: string) => {
            setRange(v);
            setFilters(rangeFor(v));
          }}
        >
          <ToggleGroupItem value="today">{tr("Today")}</ToggleGroupItem>
          <ToggleGroupItem value="week">{tr("This week")}</ToggleGroupItem>
          <ToggleGroupItem value="month">{tr("This month")}</ToggleGroupItem>
        </ToggleGroup>
        <div className="w-40">
          <DatePicker value={filters.from} onChange={(v) => { setRange(""); setFilters({ from: v }); }} placeholder={tr("From date")} />
        </div>
        <div className="w-40">
          <DatePicker value={filters.to} onChange={(v) => { setRange(""); setFilters({ to: v }); }} placeholder={tr("To date")} />
        </div>
        <FilterSelect label={tr("Status")} value={filters.status} onChange={(e) => setFilters({ status: e.target.value as SaleRow["status"] | "" })}>
          <option value="">{tr("All statuses")}</option>
          {(Object.keys(STATUS_LABEL) as SaleStatus[]).map((s) => (
            <option key={s} value={s}>
              {tr(STATUS_LABEL[s])}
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
        {filtered && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setRange("");
              setFilters(EMPTY_SALE_FILTERS);
            }}
          >
            {tr("Reset")}
          </Button>
        )}
      </FilterBar>

      <DataTable
        columns={columns}
        data={data?.items ?? []}
        isLoading={isLoading}
        noun="invoice"
        emptyMessage={tr("No sales match.")}
        columnsKey="sales"
        serverPagination={{ page, pageSize, total: data?.total ?? 0, onPageChange: setPage }}
      />

      <PaySaleDialog row={paying} currency={currency} onClose={() => setPaying(null)} />
      <SaleNotesDialog row={editing} currency={currency} onClose={() => setEditing(null)} />
      <CancelSaleDialog row={cancelling} currency={currency} onClose={() => setCancelling(null)} />
    </div>
  );
};
