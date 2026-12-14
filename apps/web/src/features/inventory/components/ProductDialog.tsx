import React, { useEffect, useState } from "react";
import { FormDialog, FormField, FormSection, Input, Select, Switch } from "@biometric/ui";
import { PRODUCT_IMAGE_MAX_BYTES, QUANTITY_PATTERN } from "@biometric/shared";
import { useInventoryAction, useProductCategories } from "../hooks/useInventory";
import { productsApi, type ProductInput, type ProductItem } from "../services/inventory.service";
import { tr } from "@/i18n";

interface Form {
  name: string;
  sku: string;
  barcode: string;
  categoryId: string;
  unit: string;
  salePrice: string;
  costPrice: string;
  taxRate: string;
  trackStock: boolean;
  minStock: string;
  isActive: boolean;
}

const EMPTY: Form = {
  name: "", sku: "", barcode: "", categoryId: "", unit: "pcs", salePrice: "", costPrice: "0", taxRate: "0",
  trackStock: true, minStock: "", isActive: true,
};

const toForm = (p: ProductItem): Form => ({
  name: p.name, sku: p.sku, barcode: p.barcode ?? "", categoryId: p.categoryId ?? "", unit: p.unit, salePrice: p.salePrice,
  costPrice: p.costPrice, taxRate: String(Number(p.taxRate)), trackStock: p.trackStock,
  minStock: p.minStock === null ? "" : String(Number(p.minStock)), isActive: p.isActive,
});

const MONEY = /^\d+(\.\d{1,2})?$/;

function problem(f: Form): string | null {
  if (!f.name.trim()) return "Enter a name.";
  if (!f.sku.trim()) return "Enter a SKU.";
  if (!MONEY.test(f.salePrice.trim())) return "Enter the sale price such as 12 or 12.50.";
  if (!MONEY.test(f.costPrice.trim())) return "Enter the cost price such as 8 or 8.50.";
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(f.taxRate.trim()) || Number(f.taxRate) > 100) return "Tax rate must be between 0 and 100.";
  if (f.minStock.trim() && !QUANTITY_PATTERN.test(f.minStock.trim())) return "Minimum stock must be a number.";
  return null;
}

interface Props {
  /** "new", a product to edit, or null when closed. */
  target: ProductItem | "new" | null;
  onClose: () => void;
}

/** Add or edit a product, with its picture (PNG or JPEG, up to 1 MB). */
export const ProductDialog: React.FC<Props> = ({ target, onClose }) => {
  const categories = useProductCategories(!!target);
  const [form, setForm] = useState<Form>(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setForm(target && target !== "new" ? toForm(target) : EMPTY);
    setFile(null);
    setRemoveImage(false);
    setError(null);
  }, [target]);

  const save = useInventoryAction(async ({ id, input }: { id: string | null; input: ProductInput }) => {
    const saved = await productsApi.save(id, input);
    // The picture goes after the product exists; a picture problem is reported but the product stays saved.
    if (file) {
      try {
        await productsApi.uploadImage(saved.id, file);
      } catch (err) {
        return { message: `${saved.message} The picture was not saved: ${err instanceof Error ? err.message : "try again."}` };
      }
    } else if (removeImage && id) {
      await productsApi.removeImage(id);
    }
    return saved;
  }, "Could not save the product.");

  if (!target) return null;
  const editing = target !== "new" ? target : null;
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const bad = problem(form);
    if (bad) return setError(bad);
    const blank = (v: string) => v.trim() || null;
    save.mutate(
      {
        id: editing?.id ?? null,
        input: {
          name: form.name.trim(), sku: form.sku.trim(), barcode: blank(form.barcode), categoryId: form.categoryId || null,
          unit: form.unit.trim() || "pcs", salePrice: form.salePrice.trim(), costPrice: form.costPrice.trim(),
          taxRate: form.taxRate.trim(), trackStock: form.trackStock, minStock: blank(form.minStock), isActive: form.isActive,
        },
      },
      { onSuccess: onClose }
    );
  };

  const pick = (f: File | undefined) => {
    if (!f) return setFile(null);
    if (f.size > PRODUCT_IMAGE_MAX_BYTES) return setError(tr("The picture is too large (max 1 MB)."));
    if (f.type !== "image/png" && f.type !== "image/jpeg") return setError(tr("The picture must be a PNG or JPEG image."));
    setError(null);
    setFile(f);
    setRemoveImage(false);
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={editing ? tr("Edit {name}", { name: editing.name }) : tr("Add product")}
      size="md"
      onSubmit={submit}
      submitLabel={tr("Save")}
      isLoading={save.isPending}
      footerNote={error ? <span className="text-bad">{error}</span> : undefined}
    >
      <FormSection columns={2}>
        <Input label={tr("Name")} required value={form.name} onChange={(e) => set({ name: e.target.value })} />
        <Input label={tr("SKU")} required value={form.sku} onChange={(e) => set({ sku: e.target.value })} />
        <Input label={tr("Barcode")} value={form.barcode} onChange={(e) => set({ barcode: e.target.value })} />
        <Select label={tr("Group")} value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
          <option value="">{tr("None")}</option>
          {categories.items.filter((c) => c.isActive || c.id === form.categoryId).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <Input label={tr("Sale price")} required inputMode="decimal" value={form.salePrice} onChange={(e) => set({ salePrice: e.target.value })} />
        <Input label={tr("Cost price")} inputMode="decimal" value={form.costPrice} onChange={(e) => set({ costPrice: e.target.value })} />
        <Input label={tr("Tax rate (%)")} inputMode="decimal" value={form.taxRate} onChange={(e) => set({ taxRate: e.target.value })} />
        <Input label={tr("Unit")} placeholder={tr("pcs, kg, bottle")} value={form.unit} onChange={(e) => set({ unit: e.target.value })} />
        <Input label={tr("Minimum stock")} inputMode="decimal" placeholder={tr("No warning")} value={form.minStock} onChange={(e) => set({ minStock: e.target.value })} disabled={!form.trackStock} />
        <FormField label={tr("Count stock")} hint={tr("Off for items with no stock to count.")}>
          <Switch checked={form.trackStock} onCheckedChange={(v) => set({ trackStock: v })} />
        </FormField>
        <div className="sm:col-span-2">
          <FormField label={tr("Picture")} hint={tr("PNG or JPEG, up to 1 MB.")}>
            <div className="flex items-center gap-3">
              {editing?.imageVersion && !file && !removeImage && (
                <img src={productsApi.imageUrl(editing.id, editing.imageVersion)} alt="" className="h-14 w-14 rounded-md object-cover border border-line" />
              )}
              <input type="file" accept="image/png,image/jpeg" onChange={(e) => pick(e.target.files?.[0])} className="text-sm" />
              {editing?.imageVersion && !file && !removeImage && (
                <button type="button" className="text-sm text-bad" onClick={() => setRemoveImage(true)}>
                  {tr("Remove picture")}
                </button>
              )}
            </div>
          </FormField>
        </div>
      </FormSection>
    </FormDialog>
  );
};
