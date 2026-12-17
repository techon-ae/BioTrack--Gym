import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { tr } from "@/i18n";
import { membershipsApi, type MembershipFilters } from "../services/memberships.service";

export const membershipKeys = {
  all: ["memberships"] as const,
  list: (f: MembershipFilters, page: number) => ["memberships", "list", f, page] as const,
  detail: (id: string) => ["memberships", "detail", id] as const,
  trainers: ["memberships", "trainers"] as const,
};

export const EMPTY_FILTERS: MembershipFilters = {
  search: "", expiry: "ALL", status: "", branchId: "", planId: "", categoryId: "", trainerId: "",
  startFrom: "", startTo: "", endFrom: "", endTo: "", unpaid: false,
};

const PAGE_SIZE = 50;

/** The memberships page: filter, page, rows and counts per expiry tab. */
export function useMembershipList() {
  const [filters, setFiltersState] = useState<MembershipFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: membershipKeys.list(filters, page),
    queryFn: () => membershipsApi.list(filters, page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
  /** Any filter change goes back to page 1. */
  const setFilters = (patch: Partial<MembershipFilters>) => {
    setFiltersState((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  return { filters, setFilters, page, setPage, pageSize: PAGE_SIZE, data: query.data, isLoading: query.isLoading };
}

export const useTrainerOptions = () =>
  useQuery({ queryKey: membershipKeys.trainers, queryFn: membershipsApi.trainerOptions, staleTime: 5 * 60_000 });

/**
 * Wraps one membership action with a toast and a refresh of every membership query.
 * `fn` gets the action's input and returns the API answer with a message.
 */
/** With `receipt`, the success message has a "Print receipt" button for the membership that was just sold. */
export const receiptToast = (message: string, membershipId: string) =>
  toast.success(message, {
    duration: 12_000,
    action: {
      label: tr("Print receipt"),
      // The click is a fresh user gesture, so the new tab is not blocked.
      onClick: () => void membershipsApi.openInvoice(membershipId, "full").catch((err) => toast.error(errorMessage(err, tr("Could not open the invoice.")))),
    },
  });

export function useMembershipAction<Input>(fn: (input: Input) => Promise<{ message: string; id?: string }>, failText: string, options: { receipt?: boolean } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (res) => {
      if (options.receipt && res.id) receiptToast(res.message, res.id);
      else toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: membershipKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, failText)),
  });
}
