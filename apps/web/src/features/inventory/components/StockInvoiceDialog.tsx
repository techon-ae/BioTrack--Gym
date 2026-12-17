import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Combobox, DatePicker, FormDialog, FormField, FormSection, Input, Select, Switch } from "@biometric/ui";
import { fromCents, invoiceAmounts, QUANTITY_PATTERN, type StockInvoiceKind } from "@biometric/shared";
import { useInventoryAction, useSuppliers } from "../hooks/useInventory";
import { productsApi, stockInvoicesApi, type StockInvoiceDetail, type StockInvoiceInput } from "../services/inventory.service";
import { usePagedOptions } from "@/lib/usePagedOptions";
import { tr } from "@/i18n";

interface LineForm {
  key: number;
  productId: string;
  label: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  taxRate: string;
}

interface Form {
  kind: StockInvoiceKind;
  branchId: string;
  invoiceDate: string;
  supplierId: string;
  supplierRef: string;
  notes: string;
  post: boolean;
  lines: LineForm[];
}

const MONEY = /^\d+(\.\d{1,2})?$/;
let lineKey = 0;
const newLine = (): LineForm => ({ key: ++lineKey, productId: "", label: "", quantity: "1", unitPrice: "", discount: "", taxRate: "0" });

function fromDetail(d: StockInvoiceDetail): Form {
  return {
    kind: d.kind as StockInvoiceKind,
    branchId: d.branchId,
    invoiceDate: d.invoiceDate,
    supplierId: d.supplierId ?? "",
    supplierRef: d.supplierRef ?? "",
    notes: d.notes ?? "",
    post: false,
    lines: d.lines.map((l) => ({
      key: ++lineKey,
      productId: l.productId ?? "",
      label: l.sku ? `${l.productName} (${l.sku})` : l.productName,
      quantity: String(Number(l.quantity)),
      unitPrice: l.unitPrice,
      discount: Number(l.discount) ? l.discount : "",
      taxRate: String(Number(l.taxRate)),
    })),
  };
}

export type StockInvoiceTarget = { kind: StockInvoiceKind } | { edit: StockInvoiceDetail };

interface Props {
  target: StockInvoiceTarget | null;
  today: string;
  branches: { id: string; name: string }[];
  onClose: () => void;
}

/** Enter a purchase or opening-stock invoice, or change a draft. Posting adds the stock. */
export const StockInvoiceDialog: React.FC<Props> = ({ target, today, branches, onClose }) => {
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const suppliers = useSuppliers(!!target);
  const products = usePagedOptions(["inventory", "product-options"], productsApi.options, { enabled: !!target });

  useEffect(() => {
    if (!target) return setForm(null);
    setError(null);
    setForm(
      "edit" in target
        ? fromDetail(target.edit)
        : { kind: target.kind, branchId: branches[0]?.id ?? "", invoiceDate: today, supplierId: "", supplierRef: "", notes: "", post: false, lines: [newLine()] }
    );
    // A new dialog resets the form; a refetch of the branches must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const editId = target && "edit" in target ? target.edit.id : null;
  const save = useInventoryAction(
    (input: StockInvoiceInput) => (editId ? stockInvoicesApi.update(editId, input) : stockInvoicesApi.create(input)),
    "Could not save the invoice."
  );
  if (!target || !form) return null;

  const opening = form.kind === "OPENING_STOCK";
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const setLine = (key: number, patch: Partial<LineForm>) => set({ lines: form.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) });

  const valid = form.lines.filter((l) => MONEY.test(l.unitPrice) && QUANTITY_PATTERN.test(l.quantity));
  let totals = { subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 };
  try {
    totals = invoiceAmounts(
      valid.map((l) => ({ quantity: l.quantity, unitPrice: l.unitPrice, discount: opening || !MONEY.test(l.discount) ? 0 : l.discount, taxRate: opening ? 0 : Number(l.taxRate) || 0 }))
    );
  } catch {
    // A discount over the line amount: the totals stay at 0 and the submit check explains it.
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.branchId) return setError(tr("Pick the branch."));
    if (!opening && !form.supplierId) return setError(tr("Pick the supplier."));
    if (form.lines.some((l) => !l.productId)) return setError(tr("Pick a product on every line."));
    if (form.lines.some((l) => !QUANTITY_PATTERN.test(l.quantity) || Number(l.quantity) <= 0)) return setError(tr("Every quantity must be more than 0."));
    if (form.lines.some((l) => !MONEY.test(l.unitPrice))) return setError(tr("Enter the cost of every line such as 6 or 6.50."));
    if (form.lines.some((l) => l.discount && !MONEY.test(l.discount))) return setError(tr("Enter line discounts as amounts."));
    if (form.lines.some((l) => !/^\d{1,3}(\.\d{1,2})?$/.test(l.taxRate) || Number(l.taxRate) > 100)) return setError(tr("Tax rate must be between 0 and 100."));
    if (new Set(form.lines.map((l) => l.productId)).size !== form.lines.length) return setError(tr("A product is on two lines. Join them into one."));
    save.mutate(
      {
        kind: form.kind,
        branchId: form.branchId,
        invoiceDate: form.invoiceDate,
        supplierId: opening ? null : form.supplierId,
        supplierRef: opening ? null : form.supplierRef.trim() || null,
        notes: form.notes.trim() || null,
        post: form.post,
        lines: form.lines.map((l) => ({
          productId: l.productId,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discount: opening || !l.discount ? undefined : l.discount,
          taxRate: opening ? undefined : l.taxRate,
        })),
      },
      { onSuccess: onClose }
    );
  };

  const number = target && "edit" in target ? target.edit.number : "";
  const title = editId
    ? tr(opening ? "Edit opening stock {number}" : "Edit purchase invoice {number}", { number })
    : tr(opening ? "Enter opening stock" : "Enter purchase invoice");

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      size="xl"
      onSubmit={submit}
      submitLabel={form.post ? tr("Save and post") : tr("Save draft")}
      isLoading={save.isPending}
      footerNote={error ? <span className="text-bad">{error}</span> : <span>{tr("Total")} <strong className="text-ink">{fromCents(totals.totalCents)}</strong>{totals.taxCents ? ` (${tr("Tax").toLowerCase()} ${fromCents(totals.taxCents)})` : ""}</span>}
    >
      <FormSection columns={3}>
        {branches.length > 1 && (
          <Select label={tr("Branch")} required value={form.branchId} onChange={(e) => set({ branchId: e.target.value })} disabled={!!editId}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </Select>
        )}
        <FormField label={tr("Invoice date")} required>
          <DatePicker value={form.invoiceDate} onChange={(v) => set({ invoiceDate: v })} max={today} />
        </FormField>
        {!opening && (
          <Select label={tr("Supplier")} required value={form.supplierId} onChange={(e) => set({ supplierId: e.target.value })}>
            <option value="">{tr("Pick a supplier")}</option>
            {suppliers.items.filter((s) => s.isActive || s.id === form.supplierId).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </Select>
        )}
        {!opening && <Input label={tr("Supplier invoice no.")} value={form.supplierRef} onChange={(e) => set({ supplierRef: e.target.value })} />}
      </FormSection>

      <div className="mt-4 space-y-2">
        <div className="hidden sm:grid grid-cols-[minmax(0,3fr)_5rem_6rem_6rem_5rem_2rem] gap-2 text-xs font-semibold uppercase text-ink-3">
          <span>{tr("Product")}</span>
          <span>{tr("Qty")}</span>
          <span>{opening ? "Cost each" : "Cost each"}</span>
          <span>{opening ? "" : "Discount"}</span>
          <span>{opening ? "" : "Tax %"}</span>
          <span />
        </div>
        {form.lines.map((l) => (
          <div key={l.key} className="grid gap-2 sm:grid-cols-[minmax(0,3fr)_5rem_6rem_6rem_5rem_2rem] items-start">
            <Combobox
              options={products.items.map((p) => ({ value: p.id, label: p.name, description: p.sku }))}
              value={l.productId}
              selectedLabel={l.label}
              onChange={(value, option) => {
                const p = products.items.find((x) => x.id === value);
                setLine(l.key, { productId: value, label: option?.label ?? "", unitPrice: l.unitPrice || p?.costPrice || "", taxRate: opening ? "0" : p?.taxRate ? String(Number(p.taxRate)) : l.taxRate });
              }}
              onSearchChange={products.onSearchChange}
              isLoading={products.isLoading}
              hasMore={products.hasMore}
              onLoadMore={products.loadMore}
              isLoadingMore={products.isLoadingMore}
              placeholder={tr("Search name, SKU or barcode")}
            />
            <Input aria-label={tr("Quantity")} inputMode="decimal" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
            <Input aria-label={tr("Cost each")} inputMode="decimal" value={l.unitPrice} onChange={(e) => setLine(l.key, { unitPrice: e.target.value })} />
            {opening ? <span /> : <Input aria-label={tr("Line discount")} inputMode="decimal" placeholder="0.00" value={l.discount} onChange={(e) => setLine(l.key, { discount: e.target.value })} />}
            {opening ? <span /> : <Input aria-label={tr("Tax rate")} inputMode="decimal" value={l.taxRate} onChange={(e) => setLine(l.key, { taxRate: e.target.value })} />}
            <Button type="button" variant="ghost" aria-label={tr("Remove line")} disabled={form.lines.length === 1} onClick={() => set({ lines: form.lines.filter((x) => x.key !== l.key) })}>
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" className="gap-1.5" onClick={() => set({ lines: [...form.lines, newLine()] })}>
          <Plus className="w-3.5 h-3.5" />
          {tr("Add line")}
        </Button>
      </div>

      <FormSection columns={2}>
        <Input label={tr("Notes")} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        <FormField label={tr("Post now")} hint={tr("Posting adds the stock. A draft can still be changed.")}>
          <Switch checked={form.post} onCheckedChange={(v) => set({ post: v })} />
        </FormField>
      </FormSection>
    </FormDialog>
  );
};
