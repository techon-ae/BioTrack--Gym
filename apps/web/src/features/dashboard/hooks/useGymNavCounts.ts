import { useQueries } from "@tanstack/react-query";
import type { ModuleKey } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { membershipsApi } from "../../memberships/services/memberships.service";
import { EMPTY_FILTERS } from "../../memberships/hooks/useMemberships";
import { paymentsApi } from "../../payments/services/payments.service";
import { gymSetupApi } from "../../gym-setup/services/gym-setup.service";
import { categoriesApi, productsApi, stockInvoicesApi, suppliersApi } from "../../inventory/services/inventory.service";
import { EMPTY_INVOICE_FILTERS, EMPTY_PRODUCT_FILTERS } from "../../inventory/hooks/useInventory";
import { areasApi, doorsApi, timezonesApi } from "../../access-control/services/access-control.service";

/**
 * One count per gym page, shown as the badge beside it in the sidebar, like Branches and
 * Departments. A page is asked only when the person may read it. The keys sit under each
 * feature's own prefix, so saving there refreshes the badge too.
 */
const COUNTS: { page: string; module: ModuleKey; key: readonly unknown[]; load: () => Promise<number> }[] = [
  { page: "memberships", module: "memberships", key: ["memberships", "nav-count"], load: async () => (await membershipsApi.list(EMPTY_FILTERS, 1, 1)).total },
  {
    page: "payments",
    module: "payments",
    key: ["payments", "nav-count"],
    load: async () => (await paymentsApi.list({ search: "", from: "", to: "", methodId: "", branchId: "", voided: false }, 1, 1)).total,
  },
  { page: "products", module: "products", key: ["inventory", "nav-count", "products"], load: async () => (await productsApi.list(EMPTY_PRODUCT_FILTERS, 1, 1)).total },
  { page: "product-groups", module: "products", key: ["inventory", "nav-count", "groups"], load: async () => (await categoriesApi.list()).length },
  { page: "suppliers", module: "suppliers", key: ["inventory", "nav-count", "suppliers"], load: async () => (await suppliersApi.list()).length },
  {
    page: "stock-invoices",
    module: "stock_invoices",
    key: ["inventory", "nav-count", "invoices"],
    load: async () => (await stockInvoicesApi.list(EMPTY_INVOICE_FILTERS, 1, 1)).total,
  },
  { page: "doors", module: "doors", key: ["access-control", "nav-count", "doors"], load: async () => (await doorsApi.list()).length },
  { page: "areas", module: "areas", key: ["access-control", "nav-count", "areas"], load: async () => (await areasApi.list()).length },
  { page: "timezones", module: "timezones", key: ["access-control", "nav-count", "timezones"], load: async () => (await timezonesApi.list()).length },
  { page: "plans", module: "subscription_plans", key: ["gym-setup", "nav-count", "plans"], load: async () => (await gymSetupApi.plans.list()).length },
  { page: "plan-groups", module: "subscription_plans", key: ["gym-setup", "nav-count", "groups"], load: async () => (await gymSetupApi.categories.list()).length },
  { page: "trainers", module: "trainers", key: ["gym-setup", "nav-count", "trainers"], load: async () => (await gymSetupApi.trainers.list()).length },
  { page: "payment-methods", module: "payment_methods", key: ["gym-setup", "nav-count", "methods"], load: async () => (await gymSetupApi.paymentMethods.list()).length },
  { page: "discounts", module: "discounts", key: ["gym-setup", "nav-count", "discounts"], load: async () => (await gymSetupApi.discounts.list()).length },
];

/** Page id to its count; a page with no count yet (or no right to read) is missing. */
export function useGymNavCounts(can: CanFn): Record<string, string> {
  const results = useQueries({
    queries: COUNTS.map((c) => ({
      queryKey: c.key,
      queryFn: c.load,
      enabled: can(c.module, "read"),
      staleTime: 60_000,
    })),
  });
  const counts: Record<string, string> = {};
  COUNTS.forEach((c, i) => {
    const n = results[i].data;
    if (typeof n === "number") counts[c.page] = String(n);
  });
  return counts;
}
