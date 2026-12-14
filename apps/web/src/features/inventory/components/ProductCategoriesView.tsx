import React, { useMemo } from "react";
import { FormSection, Input, type ColumnDef } from "@biometric/ui";
import { SetupListShell } from "@/features/gym-setup/components/SetupListShell";
import type { SetupViewProps } from "@/features/gym-setup/components/setup-view-props";
import { useProductCategories } from "../hooks/useInventory";
import type { ProductCategoryInput, ProductCategoryItem } from "../services/inventory.service";
import { tr } from "@/i18n";

interface Form {
  name: string;
  isActive: boolean;
}

function toInput(f: Form): { input: ProductCategoryInput } | { error: string } {
  if (!f.name.trim()) return { error: "Enter a name." };
  return { input: { name: f.name.trim(), isActive: f.isActive } };
}

/** Product groups such as "Drinks" or "Supplements". Deleting one leaves its products with no group. */
export const ProductCategoriesView: React.FC<SetupViewProps> = ({ can }) => {
  const list = useProductCategories();
  const columns = useMemo<ColumnDef<ProductCategoryItem, unknown>[]>(
    () => [
      { accessorKey: "name", header: tr("Group"), cell: ({ row }) => <span className="font-medium text-ink">{row.original.name}</span> },
      { accessorKey: "productsCount", header: tr("Products") },
    ],
    []
  );
  return (
    <SetupListShell<ProductCategoryItem, Form>
      noun="product group"
      items={list.items}
      isLoading={list.isLoading}
      columns={columns}
      emptyForm={{ name: "", isActive: true }}
      toForm={(c) => ({ name: c.name, isActive: c.isActive })}
      toInput={toInput}
      withActive={(c, isActive) => ({ name: c.name, isActive })}
      save={list.save as never}
      remove={list.remove}
      canCreate={can("products", "create")}
      canUpdate={can("products", "update")}
      canDelete={can("products", "delete")}
      renderForm={(f, set) => (
        <FormSection>
          <Input label={tr("Name")} required value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />
        </FormSection>
      )}
    />
  );
};
