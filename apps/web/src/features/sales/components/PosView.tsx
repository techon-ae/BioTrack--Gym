import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, ScanBarcode, UserRound } from "lucide-react";
import { Button, Combobox, Select, toast, cn } from "@biometric/ui";
import { discountUsable, toCents } from "@biometric/shared";
import { categoriesApi, productsApi, type ProductItem } from "@/features/inventory/services/inventory.service";
import { useSetupList } from "@/features/gym-setup/hooks/useSetupList";
import type { SetupViewProps } from "@/features/gym-setup/components/setup-view-props";
import { membershipsApi } from "@/features/memberships/services/memberships.service";
import { errorMessage } from "@/lib/error-message";
import { tr } from "@/i18n";
import { newPaymentRow, usePosCart } from "../hooks/usePosCart";
import { saleKeys, useSaleSettings } from "../hooks/useSales";
import { salesApi } from "../services/sales.service";
import { PosCartPanel } from "./PosCart";
import { usePagedOptions } from "@/lib/usePagedOptions";
import { PosProductGrid } from "./PosProductGrid";

const today = () => new Date().toISOString().slice(0, 10);

/** The cash counter: pick a member or walk-in, scan or tap items, discount, pay or charge to account, print. */
export const PosView: React.FC<SetupViewProps> = ({ can, branches }) => {
  const queryClient = useQueryClient();
  const settings = useSaleSettings();
  const cart = usePosCart(settings.data?.pricesIncludeTax ?? true);
  const methods = useSetupList("paymentMethods");
  const presets = useSetupList("discounts");
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [member, setMember] = useState({ id: "", label: "", search: "" });
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lastSaleId, setLastSaleId] = useState<string | null>(null);
  const currency = settings.data?.currency ?? "";
  const activeBranch = branchId || branches[0]?.id || "";

  const categories = useQuery({ queryKey: ["inventory", "categories", "pos"], queryFn: () => categoriesApi.list(), staleTime: 60_000 });
  const products = useQuery({
    queryKey: ["inventory", "pos-products", activeBranch, categoryId, search],
    queryFn: () => productsApi.list({ search, categoryId, branchId: activeBranch, status: "ACTIVE", lowStock: false }, 1, 60),
    enabled: !!activeBranch,
    placeholderData: (prev) => prev,
  });
  const members = usePagedOptions(["sales", "member-options"], membershipsApi.memberOptions);

  const usable = presets.items.filter((d) => discountUsable(d, today(), "PRODUCT"));
  const create = useMutation({ mutationFn: salesApi.create });

  /** Scan: Enter in the search box adds the product whose barcode or SKU matches exactly. */
  const scan = async () => {
    const text = search.trim();
    if (!text) return;
    const found = await productsApi.options(text);
    const exact = found.find((p) => p.sku.toLowerCase() === text.toLowerCase()) ?? (found.length === 1 ? found[0] : undefined);
    if (!exact) return toast.error(tr("No product with that barcode or code."));
    const full = (await productsApi.list({ search: exact.sku, categoryId: "", branchId: activeBranch, status: "ACTIVE", lowStock: false }, 1, 5)).items.find((p) => p.id === exact.id);
    if (full) pick(full);
    setSearch("");
  };

  const pick = (p: ProductItem) => {
    if (p.trackStock && Number(p.onHand) <= (cart.lines.find((l) => l.product.id === p.id) ? Number(cart.lines.find((l) => l.product.id === p.id)!.quantity) : 0)) {
      return toast.error(tr("No more stock of {name} at this branch.", { name: p.name }));
    }
    setError(null);
    cart.add(p);
  };

  const complete = () => {
    setError(null);
    if (!cart.amounts) return setError(cart.problem ?? "Add an item first.");
    const total = cart.amounts.totalCents;
    if (!cart.charge) {
      const rows = cart.payments.filter((p) => p.amount);
      if (rows.some((p) => !p.methodId)) return setError("Pick how the customer paid.");
      if (cart.paidCents > total) return setError("The payments are more than the total.");
      if (!member.id && cart.paidCents < total) return setError("A walk-in sale must be paid in full. Pick a member to charge the rest to their account.");
      if (member.id && cart.paidCents === 0 && total > 0 && !cart.charge) return setError("Add a payment, or switch on Charge to member account.");
    }
    // The tab is opened inside the click so the browser allows it; the receipt loads into it afterwards.
    const tab = window.open("", "_blank");
    create.mutate(cart.toInput(activeBranch, member.id || null), {
      onSuccess: (res) => {
        toast.success(res.message);
        setLastSaleId(res.id);
        salesApi.openReceipt(res.id, "small", tab).catch((err) => toast.error(errorMessage(err, tr("Could not open the receipt."))));
        cart.clear();
        queryClient.invalidateQueries({ queryKey: saleKeys.all });
        queryClient.invalidateQueries({ queryKey: ["inventory"] });
      },
      onError: (err) => {
        tab?.close();
        setError(errorMessage(err, tr("Could not save the sale.")));
      },
    });
  };

  const print = () => lastSaleId && salesApi.openReceipt(lastSaleId, "small").catch((err) => toast.error(errorMessage(err, tr("Could not open the receipt."))));
  if (!can("pos", "create")) return <p className="p-6 text-sm text-ink-2">{tr("You can look at the POS but not make sales.")}</p>;

  return (
    <div className="grid min-h-[calc(100vh-9rem)] gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]">
      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-3">
          <div className="min-w-[14rem] flex-1">
            <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-ink-3"><UserRound className="h-3.5 w-3.5" aria-hidden="true" />{tr("Customer")}</span>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <Combobox
                  options={members.items.map((m) => ({ value: m.id, label: m.name }))}
                  value={member.id}
                  selectedLabel={member.id ? member.label : tr("Walk-in customer")}
                  onChange={(value, option) => {
                    setMember((m) => ({ ...m, id: value, label: option?.label ?? "" }));
                    cart.setCharge(false);
                  }}
                  onSearchChange={members.onSearchChange}
                  isLoading={members.isLoading}
                  hasMore={members.hasMore}
                  onLoadMore={members.loadMore}
                  isLoadingMore={members.isLoadingMore}
                  placeholder={tr("Walk-in customer")}
                />
              </div>
              {member.id && (
                <Button type="button" variant="ghost" onClick={() => { setMember({ id: "", label: "", search: "" }); cart.setCharge(false); }}>
                  {tr("Walk-in")}
                </Button>
              )}
            </div>
          </div>
          {branches.length > 1 && (
            <div className="w-48">
              <Select label={tr("Branch")} value={activeBranch} onChange={(e) => { setBranchId(e.target.value); cart.clear(); }}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </div>
          )}
          <label className="relative min-w-[16rem] flex-[2]">
            <span className="sr-only">{tr("Search products or scan barcode")}</span>
            <ScanBarcode className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void scan())}
              placeholder={tr("Search products or scan barcode...")}
              className="w-full rounded-lg border border-line bg-surface py-2.5 ps-9 pe-3 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </label>
          <Button type="button" variant="secondary" aria-label={tr("Refresh")} onClick={() => products.refetch()}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {[{ id: "", name: tr("All categories") }, ...(categories.data ?? []).filter((c) => c.isActive).map((c) => ({ id: c.id, name: c.name }))].map((c) => (
            <button
              key={c.id || "all"}
              type="button"
              onClick={() => setCategoryId(c.id)}
              className={cn("shrink-0 rounded-lg border px-3.5 py-2 text-sm font-medium transition", categoryId === c.id ? "border-primary bg-primary text-white" : "border-line bg-surface text-ink hover:border-primary")}
            >
              {c.name}
            </button>
          ))}
        </div>

        <PosProductGrid products={products.data?.items ?? []} isLoading={products.isLoading} currency={currency} onPick={pick} />
      </section>

      <aside className="flex min-h-[28rem] flex-col overflow-hidden rounded-xl border border-line bg-surface lg:sticky lg:top-4 lg:h-[calc(100vh-9rem)]">
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">{tr("Order")}</h2>
          <span className="rounded-full bg-panel px-2.5 py-0.5 text-xs text-ink-2">{tr("{n} items", { n: cart.lines.length })}</span>
        </header>
        <PosCartPanel
          cart={cart}
          currency={currency}
          hasMember={!!member.id}
          discounts={usable}
          methods={methods.items}
          error={error}
          isSaving={create.isPending}
          canPrint={!!lastSaleId}
          onComplete={complete}
          onPrint={print}
        />
      </aside>
    </div>
  );
};
