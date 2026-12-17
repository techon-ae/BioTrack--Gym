import { useQueries } from "@tanstack/react-query";
import { membershipsApi, type MembershipFilters } from "@/features/memberships/services/memberships.service";
import { EMPTY_FILTERS } from "@/features/memberships/hooks/useMemberships";

export type QuickTabId = "week" | "expired" | "owing" | "overdue" | "hold" | "active";

/** One list on the front desk: its label and the memberships filter behind it. */
export const QUICK_TABS: { id: QuickTabId; label: string; filters: Partial<MembershipFilters> }[] = [
  { id: "week", label: "Ending in 7 days", filters: { expiry: "WEEK", latest: true } },
  { id: "expired", label: "Expired", filters: { expiry: "EXPIRED", latest: true } },
  { id: "owing", label: "Owing money", filters: { unpaid: true } },
  { id: "overdue", label: "Payment overdue", filters: { overdue: true } },
  { id: "hold", label: "On hold", filters: { status: "STOPPED" } },
  { id: "active", label: "Active", filters: { status: "ACTIVE", latest: true } },
];

export const quickFilters = (id: QuickTabId): MembershipFilters => ({
  ...EMPTY_FILTERS,
  ...QUICK_TABS.find((t) => t.id === id)!.filters,
});

/** How many memberships each front-desk list holds (one small query each). */
export function useQuickCounts(): Record<QuickTabId, number | undefined> {
  const results = useQueries({
    queries: QUICK_TABS.map((t) => ({
      queryKey: ["memberships", "quick-count", t.id],
      queryFn: () => membershipsApi.list(quickFilters(t.id), 1, 1),
      select: (page: { total: number }) => page.total,
      staleTime: 30_000,
    })),
  });
  return Object.fromEntries(QUICK_TABS.map((t, i) => [t.id, results[i].data])) as Record<QuickTabId, number | undefined>;
}
