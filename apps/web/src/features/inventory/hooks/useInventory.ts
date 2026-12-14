import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { tr } from "@/i18n";
import { useCrudList } from "@/features/gym-setup/hooks/useSetupList";
import {
  categoriesApi, productsApi, stockInvoicesApi, suppliersApi,
  type ProductCategoryInput, type ProductCategoryItem, type ProductFilters, type StockInvoiceFilters, type SupplierInput, type SupplierItem,
} from "../services/inventory.service";

/** Everything the inventory screens read, so one change refreshes all of it (stock moves with invoices). */
export const inventoryKeys = {
  all: ["inventory"] as const,
  categories: ["inventory", "categories"] as const,
  suppliers: ["inventory", "suppliers"] as const,
  products: (f: ProductFilters, page: number) => ["inventory", "products", f, page] as const,
  invoices: (f: StockInvoiceFilters, page: number) => ["inventory", "invoices", f, page] as const,
  invoice: (id: string) => ["inventory", "invoice", id] as const,
};

export const useProductCategories = (enabled = true) =>
  useCrudList<ProductCategoryItem, ProductCategoryInput>(inventoryKeys.categories, inventoryKeys.all, categoriesApi, enabled);

export const useSuppliers = (enabled = true) => useCrudList<SupplierItem, SupplierInput>(inventoryKeys.suppliers, inventoryKeys.all, suppliersApi, enabled);

const PAGE_SIZE = 50;

export const EMPTY_PRODUCT_FILTERS: ProductFilters = { search: "", categoryId: "", branchId: "", status: "ALL", lowStock: false };

/** The products page: filter, page and rows. Any filter change goes back to page 1. */
export function useProductList() {
  const [filters, setFiltersState] = useState<ProductFilters>(EMPTY_PRODUCT_FILTERS);
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: inventoryKeys.products(filters, page),
    queryFn: () => productsApi.list(filters, page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
  const setFilters = (patch: Partial<ProductFilters>) => {
    setFiltersState((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  return { filters, setFilters, page, setPage, pageSize: PAGE_SIZE, data: q.data, isLoading: q.isLoading };
}

export const EMPTY_INVOICE_FILTERS: StockInvoiceFilters = { search: "", kind: "", status: "", supplierId: "", branchId: "", from: "", to: "" };

export function useStockInvoiceList() {
  const [filters, setFiltersState] = useState<StockInvoiceFilters>(EMPTY_INVOICE_FILTERS);
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: inventoryKeys.invoices(filters, page),
    queryFn: () => stockInvoicesApi.list(filters, page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
  const setFilters = (patch: Partial<StockInvoiceFilters>) => {
    setFiltersState((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  return { filters, setFilters, page, setPage, pageSize: PAGE_SIZE, data: q.data, isLoading: q.isLoading };
}

/** One inventory action with a toast and a refresh of everything under "inventory". */
export function useInventoryAction<Input>(fn: (input: Input) => Promise<{ message: string }>, failText: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr(failText))),
  });
}
