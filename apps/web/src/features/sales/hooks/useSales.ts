import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { tr } from "@/i18n";
import { salesApi, type SaleFilters } from "../services/sales.service";

/** Everything the sales screens read. Selling or cancelling also changes stock, so it refreshes inventory too. */
export const saleKeys = {
  all: ["sales"] as const,
  list: (f: SaleFilters, page: number) => ["sales", "list", f, page] as const,
  detail: (id: string) => ["sales", "detail", id] as const,
  settings: ["sales", "settings"] as const,
};

export const EMPTY_SALE_FILTERS: SaleFilters = { search: "", status: "", branchId: "", from: "", to: "", owing: false };
const PAGE_SIZE = 50;

export function useSaleList() {
  const [filters, setFiltersState] = useState<SaleFilters>(EMPTY_SALE_FILTERS);
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: saleKeys.list(filters, page), queryFn: () => salesApi.list(filters, page, PAGE_SIZE), placeholderData: keepPreviousData });
  const setFilters = (patch: Partial<SaleFilters>) => {
    setFiltersState((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  return { filters, setFilters, page, setPage, pageSize: PAGE_SIZE, data: q.data, isLoading: q.isLoading };
}

export const useSaleSettings = () => useQuery({ queryKey: saleKeys.settings, queryFn: salesApi.settings, staleTime: 5 * 60_000 });

/** One sales action with a toast; refreshes sales, product stock and the sidebar counts. */
export function useSaleAction<Input>(fn: (input: Input) => Promise<{ message: string }>, failText: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: saleKeys.all });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
    onError: (err) => toast.error(errorMessage(err, tr(failText))),
  });
}
