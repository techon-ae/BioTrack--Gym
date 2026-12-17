import { API_BASE_URL, ApiError, apiClient } from "@/lib/api-client";
import { downloadFile } from "@/lib/download-file";
import { tr } from "@/i18n";

export interface PaymentRow {
  id: string;
  paidAt: string;
  /** The day in the company's time zone. */
  paidOn: string;
  amount: string;
  methodId: string;
  method: string;
  reference: string | null;
  notes: string | null;
  branchName: string;
  subscriptionId: string | null;
  invoiceNumber: string | null;
  planName: string | null;
  memberName: string | null;
  memberCode: string | null;
  memberPhone: string | null;
  memberEmail: string | null;
  receivedBy: string | null;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface PaymentPage {
  items: PaymentRow[];
  total: number;
  page: number;
  pageSize: number;
  totals: { methodId: string; method: string; count: number; total: string }[];
  received: string;
  currency: string;
  today: string;
}

/** Empty strings mean "any". */
export interface PaymentFilters {
  search: string;
  from: string;
  to: string;
  methodId: string;
  branchId: string;
  voided: boolean;
}

export interface PaymentMethodOption {
  id: string;
  name: string;
  isActive: boolean;
}

export interface OpenMembership {
  id: string;
  invoiceNumber: string;
  memberName: string;
  memberCode: string;
  planName: string;
  owed: string;
}

export interface PaymentChanges {
  paymentMethodId: string;
  amount: string;
  paidOn?: string;
  reference?: string;
  notes?: string;
}

const queryOf = (values: object) => {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === "" || value === false || value === undefined) continue;
    q.set(key, String(value));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
};

const send = <T>(path: string, method: "POST" | "PUT" | "DELETE", body: unknown) =>
  apiClient<T>(path, { method, body: JSON.stringify(body) });

export const paymentsApi = {
  list: (f: PaymentFilters, page: number, pageSize: number) => apiClient<PaymentPage>(`/payments${queryOf({ ...f, page, pageSize })}`),
  methods: () => apiClient<PaymentMethodOption[]>("/payments/methods"),
  openMemberships: (memberId: string) => apiClient<OpenMembership[]>(`/payments/open-memberships${queryOf({ memberId })}`),
  create: (input: PaymentChanges & { subscriptionId: string }) => send<{ message: string }>("/payments", "POST", input),
  update: (id: string, input: PaymentChanges) => send<{ message: string }>(`/payments/${id}`, "PUT", input),
  remove: (id: string, reason: string) => send<{ message: string }>(`/payments/${id}`, "DELETE", { reason }),
  exportExcel: (f: PaymentFilters) => downloadFile(`/payments/export${queryOf({ ...f, format: "xlsx" })}`, "payments.xlsx"),
  /** Opens the PDF in a new tab, ready to print. */
  async openPdf(f: PaymentFilters): Promise<void> {
    // The tab is opened first, inside the click, so pop-up blockers allow it.
    const tab = window.open("", "_blank");
    const res = await fetch(`${API_BASE_URL}/payments/export${queryOf({ ...f, format: "pdf" })}`, { credentials: "include" });
    if (!res.ok) {
      tab?.close();
      throw new ApiError(tr("Could not export."), res.status);
    }
    const url = URL.createObjectURL(await res.blob());
    if (tab) tab.location.href = url;
    else window.location.assign(url);
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};
