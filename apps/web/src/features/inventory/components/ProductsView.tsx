import React, { useMemo, useState } from "react";
import { Package, Pencil, Plus, Power, Trash2 } from "lucide-react";
import {
  Button, ConfirmDialog, DataTable, FilterBar, FilterSelect, RowMenu, SearchField, StatusBadge,
  type ColumnDef, type RowMenuItem,
} from "@biometric/ui";
import { isLowStock, quantityText } from "@biometric/shared";
import type { SetupViewProps } from "@/features/gym-setup/components/setup-view-props";
import { useInventoryAction, useProductCategories, useProductList } from "../hooks/useInventory";
import { productsApi, type ProductItem } from "../services/inventory.service";
import { ProductDialog } from "./ProductDialog";

/** Products with stock on hand per branch, low-stock warning, picture and filters. */
export const ProductsView: React.FC<SetupViewProps> = ({ can, branches }) => {
  const list = useProductList();
  const categories = useProductCategories();
  const [target, setTarget] = useState<ProductItem | "new" | null>(null);
  const [deleting, setDeleting] = useState<ProductItem | null>(null);
  const setActive = useInventoryAction(({ id, isActive }: { id: string; isActive: boolean }) => productsApi.setActive(id, isActive), "Could not change the product.");
  const remove = useInventoryAction(productsApi.remove, "Could not delete the product.");
  const canUpdate = can("products", "update");
  const canDelete = can("products", "delete");

  const columns = useMemo<ColumnDef<ProductItem, unknown>[]>(() => {
    const menu = (p: ProductItem): RowMenuItem[] => {
      const items: RowMenuItem[] = [];
      if (canUpdate) {
        items.push({ label: "Edit", icon: Pencil, onSelect: () => setTarget(p) });
        items.push({ label: p.isActive ? "Switch off" : "Switch on", icon: Power, onSelect: () => setActive.mutate({ id: p.id, isActive: !p.isActive }) });
      }
      if (canDelete) items.push({ label: "Delete", icon: Trash2, tone: "danger", separated: true, onSelect: () => setDeleting(p) });
      return items;
    };
    return [
      {
        id: "product",
        header: "Product",
        meta: { label: "Product" },
        cell: ({ row }) => {
          const p = row.original;
          return (
            <span className="flex items-center gap-3">
              {p.imageVersion ? (
                <img src={productsApi.imageUrl(p.id, p.imageVersion)} alt="" className="h-9 w-9 rounded-md object-cover border border-line" loading="lazy" />
              ) : (
                <span className="h-9 w-9 rounded-md bg-panel grid place-items-center text-ink-3"><Package className="h-4 w-4" /></span>
              )}
              <span>
                <span className="font-medium text-ink">{p.name}</span>
                <span className="block text-xs text-ink-3">{[p.sku, p.barcode].filter(Boolean).join(" . ")}</span>
              </span>
            </span>
          );
        },
      },
      { id: "category", header: "Group", cell: ({ row }) => row.original.categoryName ?? "" },
      { accessorKey: "salePrice", header: "Price" },
      { accessorKey: "costPrice", header: "Cost" },
      { id: "tax", header: "Tax", cell: ({ row }) => `${Number(row.original.taxRate)}%` },
      {
        id: "stock",
        header: "In stock",
        cell: ({ row }) => {
          const p = row.original;
          if (!p.trackStock) return <span className="text-ink-3">Not counted</span>;
          const low = isLowStock(p);
          return (
            <span className={low ? "text-bad font-medium" : ""}>
              {quantityText(p.onHand)} {p.unit}
              {low && <span className="block text-xs">Low (min {quantityText(p.minStock ?? 0)})</span>}
            </span>
          );
        },
      },
      { id: "status", header: "Status", cell: ({ row }) => <StatusBadge status={row.original.isActive ? "ACTIVE" : "INACTIVE"} /> },
      { id: "actions", header: "", enableHiding: false, cell: ({ row }) => { const m = menu(row.original); return m.length ? <RowMenu items={m} label={`Actions for ${row.original.name}`} /> : null; } },
    ];
  }, [canUpdate, canDelete, setActive]);

  const low = list.data?.lowStockCount ?? 0;
  return (
    <div className="space-y-3">
      <FilterBar
        right={
          can("products", "create") && (
            <Button variant="primary" className="gap-1.5" onClick={() => setTarget("new")}>
              <Plus className="w-3.5 h-3.5" />
              Add product
            </Button>
          )
        }
      >
        <SearchField value={list.filters.search} onValueChange={(v) => list.setFilters({ search: v })} placeholder="Name, SKU or barcode" />
        <FilterSelect label="Group" value={list.filters.categoryId} onChange={(e) => list.setFilters({ categoryId: e.target.value })}>
          <option value="">All groups</option>
          {categories.items.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </FilterSelect>
        <FilterSelect label="Stock at" value={list.filters.branchId} onChange={(e) => list.setFilters({ branchId: e.target.value })}>
          <option value="">All branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </FilterSelect>
        <Button variant={list.filters.lowStock ? "primary" : "secondary"} className="gap-1.5" onClick={() => list.setFilters({ lowStock: !list.filters.lowStock })}>
          Low stock{low > 0 ? ` (${low})` : ""}
        </Button>
        <FilterSelect label="Status" value={list.filters.status} onChange={(e) => list.setFilters({ status: e.target.value as "ALL" | "ACTIVE" | "INACTIVE" })}>
          <option value="ALL">All</option>
          <option value="ACTIVE">On</option>
          <option value="INACTIVE">Off</option>
        </FilterSelect>
      </FilterBar>

      <DataTable
        columns={columns}
        data={list.data?.items ?? []}
        isLoading={list.isLoading}
        noun="product"
        emptyMessage="No products match."
        columnsKey="products"
        serverPagination={{ page: list.page, pageSize: list.pageSize, total: list.data?.total ?? 0, onPageChange: list.setPage }}
      />

      <ProductDialog target={target} onClose={() => setTarget(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete product?"
        description={`"${deleting?.name}" will be deleted. If it was ever bought or sold, switch it off instead.`}
        confirmLabel="Delete"
        variant="danger"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  );
};
