import React, { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Ban, FileText, Plus, Printer, Ticket, Wallet } from "lucide-react";
import { Button, DataTable, DatePicker, FilterBar, FilterSelect, RowMenu, SearchField, StatCard, StatusBadge, ToggleGroup, ToggleGroupItem, toast, type ColumnDef, type RowMenuItem } from "@biometric/ui";
import type { CanFn } from "@/features/auth/lib/permissions";
import { CancelSaleDialog } from "@/features/sales/components/InvoiceDialogs";
import { salesApi, type SaleRow } from "@/features/sales/services/sales.service";
import { errorMessage } from "@/lib/error-message";
import { useUiStore } from "@/stores/useUiStore";
import { tr } from "@/i18n";
import { listDayPasses, type DayPassFilters, type DayPassRow } from "../services/day-pass.service";
import { DayPassDialog } from "./DayPassDialog";

interface DayPassesViewProps {
  can: CanFn;
  branches: { id: string; name: string }[];
}

const PAGE_SIZE = 25;
const dayText = (d: Date) => d.toLocaleDateString("en-CA");
const todayText = () => dayText(new Date());

/** From and to dates for a quick range (week starts on Monday). */
function rangeDates(r: "today" | "week" | "month"): { from: string; to: string } {
  const now = new Date();
  if (r === "today") return { from: dayText(now), to: dayText(now) };
  if (r === "month") return { from: dayText(new Date(now.getFullYear(), now.getMonth(), 1)), to: dayText(now) };
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return { from: dayText(monday), to: dayText(now) };
}

/** Single entries: one-visit entries sold at the desk, with totals per payment method, receipts and cancelling. */
export const DayPassesView: React.FC<DayPassesViewProps> = ({ can, branches }) => {
  const [filters, setFilters] = useState<DayPassFilters>({ from: todayText(), to: todayText(), branchId: "", search: "" });
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<DayPassRow | null>(null);
  const pendingAction = useUiStore((s) => s.pendingAction);
  useEffect(() => {
    if (pendingAction !== "day-pass") return;
    useUiStore.getState().setPendingAction(null);
    setAdding(true);
  }, [pendingAction]);
  const [range, setRange] = useState<"today" | "week" | "month" | "">("today");
  const pick = (r: "today" | "week" | "month") => {
    setRange(r);
    change(rangeDates(r));
  };
  const change = (patch: Partial<DayPassFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  const query = useQuery({ queryKey: ["sales", "day-pass", filters, page], queryFn: () => listDayPasses(filters, page, PAGE_SIZE), placeholderData: keepPreviousData });
  const summary = query.data?.summary;
  const canSell = can("pos", "create");
  const canCancel = can("invoices", "delete") || can("pos", "delete");

  const columns = useMemo<ColumnDef<DayPassRow, unknown>[]>(() => {
    const fail = (err: unknown) => toast.error(errorMessage(err, tr("Could not open the receipt.")));
    const menu = (r: DayPassRow): RowMenuItem[] => {
      const items: RowMenuItem[] = [
        { label: tr("Receipt (80 mm)"), icon: Printer, onSelect: () => salesApi.openReceipt(r.id, "small").catch(fail) },
        { label: tr("Receipt (A4)"), icon: FileText, onSelect: () => salesApi.openReceipt(r.id, "full").catch(fail) },
      ];
      if (canCancel && !r.cancelled) items.push({ label: tr("Cancel"), icon: Ban, tone: "danger", separated: true, onSelect: () => setCancelling(r) });
      return items;
    };
    return [
      { accessorKey: "date", header: tr("Date") },
      { accessorKey: "number", header: tr("No.") },
      { id: "details", header: tr("Customer"), cell: ({ row }) => row.original.details || <span className="text-ink-3">{tr("Walk-in")}</span> },
      { id: "branch", header: tr("Branch"), cell: ({ row }) => row.original.branchName },
      { accessorKey: "method", header: tr("Paid by") },
      { id: "fee", header: tr("Fee"), cell: ({ row }) => <span className="font-semibold text-ink">{row.original.total}</span> },
      { id: "status", header: tr("Status"), cell: ({ row }) => <StatusBadge status={row.original.cancelled ? "CANCELLED" : "PAID"} label={row.original.cancelled ? tr("Cancelled") : tr("Paid")} /> },
      { id: "actions", header: "", enableHiding: false, cell: ({ row }) => <RowMenu items={menu(row.original)} label={tr("Actions for {name}", { name: row.original.number })} /> },
    ];
  }, [canCancel]);

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={tr("Single entries")} value={`${summary?.count ?? 0}`} icon={Ticket} featured />
        <StatCard label={tr("Collected")} value={summary?.amount ?? "0.00"} icon={Wallet} />
        {(summary?.methods ?? []).slice(0, 2).map((m) => (
          <StatCard key={m.name} label={m.name} value={m.amount} icon={Wallet} />
        ))}
      </div>
      <FilterBar
        right={
          canSell && (
            <Button variant="primary" className="gap-1.5" onClick={() => setAdding(true)}>
              <Plus className="w-3.5 h-3.5" />
              {tr("New single entry")}
            </Button>
          )
        }
      >
        <ToggleGroup variant="segmented" type="single" value={range} onValueChange={(v: string) => v && pick(v as "today" | "week" | "month")}>
          <ToggleGroupItem value="today">{tr("Today")}</ToggleGroupItem>
          <ToggleGroupItem value="week">{tr("This week")}</ToggleGroupItem>
          <ToggleGroupItem value="month">{tr("This month")}</ToggleGroupItem>
        </ToggleGroup>
        <div className="w-40">
          <DatePicker value={filters.from} onChange={(v) => { setRange(""); change({ from: v }); }} placeholder={tr("From date")} />
        </div>
        <div className="w-40">
          <DatePicker value={filters.to} onChange={(v) => { setRange(""); change({ to: v }); }} placeholder={tr("To date")} />
        </div>
        {branches.length > 1 && (
          <FilterSelect label={tr("Branch")} value={filters.branchId} onChange={(e) => change({ branchId: e.target.value })}>
            <option value="">{tr("All branches")}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </FilterSelect>
        )}
        <SearchField value={filters.search} onValueChange={(v) => change({ search: v })} placeholder={tr("Number, name or mobile")} className="[&>input]:w-64" />
      </FilterBar>
      <DataTable
        columns={columns}
        data={query.data?.items ?? []}
        isLoading={query.isLoading}
        noun="single entry"
        emptyMessage={tr("No single entries in these dates.")}
        columnsKey="day-passes"
        serverPagination={{ page, pageSize: PAGE_SIZE, total: query.data?.total ?? 0, onPageChange: setPage }}
      />
      <DayPassDialog open={adding} onClose={() => setAdding(false)} branches={branches} />
      {/* The cancel dialog only needs the invoice id and number. */}
      <CancelSaleDialog row={cancelling as unknown as SaleRow | null} currency="" onClose={() => setCancelling(null)} />
    </div>
  );
};
