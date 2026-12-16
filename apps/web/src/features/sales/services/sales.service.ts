import { API_BASE_URL, ApiError, apiClient } from "@/lib/api-client";
import { downloadFile } from "@/lib/download-file";
import type { SalePayStatus } from "@biometric/shared";

export type SaleStatus = SalePayStatus | "VOID";

export interface SaleRow {
  id: string;
  number: string;
  invoiceDate: string;
  status: SaleStatus;
  branchId: string;
  branchName: string;
  memberId: string | null;
  memberName: string;
  memberCode: string | null;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  total: string;
  paid: string;
  balance: string;
  linesCount: number;
  notes: string | null;
  createdAt: string;
}

export interface SaleDetail extends SaleRow {
  lines: { id: string; lineNo: number; name: string; sku: string | null; quantity: string; unitPrice: string; discount: string; taxRate: string; taxAmount: string; lineTotal: string }[];
  payments: { id: string; amount: string; method: string; paidAt: string; reference: string | null; voidedAt: string | null }[];
  voidReason: string | null;
  createdBy: string | null;
  discountName: string | null;
}

export interface SalePage {
  items: SaleRow[];
  total: number;
  page: number;
  pageSize: number;
  summary: { count: number; sales: string; paid: string; owing: string };
}

export interface SaleFilters {
  search: string;
  status: "" | SaleStatus;
  branchId: string;
  from: string;
  to: string;
  owing: boolean;
}

export interface SaleLineInput {
  productId: string;
  quantity: string;
  unitPrice?: string;
  discount?: string;
}

export interface SalePaymentInput {
  paymentMethodId: string;
  amount: string;
  reference?: string;
}

export interface CreateSaleInput {
  branchId: string;
  memberId?: string | null;
  lines: SaleLineInput[];
  discountId?: string | null;
  manualDiscount?: { type: "PERCENT" | "AMOUNT"; value: string };
  taxExempt?: boolean;
  notes?: string | null;
  payments?: SalePaymentInput[];
}

const query = (values: Record<string, string | number | boolean>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) if (v !== "" && v !== false) q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};

const send = <T>(path: string, method: "POST" | "PUT", body: unknown) => apiClient<T>(path, { method, body: JSON.stringify(body) });

export const salesApi = {
  settings: () => apiClient<{ pricesIncludeTax: boolean; currency: string }>("/sales/settings"),
  list: (f: SaleFilters, page: number, pageSize: number) => apiClient<SalePage>(`/sales${query({ ...f, page, pageSize })}`),
  exportExcel: (f: SaleFilters) => downloadFile(`/sales/export${query({ ...f })}`, "sales-invoices.xlsx"),
  detail: (id: string) => apiClient<SaleDetail>(`/sales/${id}`),
  create: (input: CreateSaleInput) => send<{ id: string; number: string; total: string; paid: string; balance: string; message: string }>("/sales", "POST", input),
  pay: (id: string, input: SalePaymentInput) => send<{ message: string }>(`/sales/${id}/payments`, "POST", input),
  setNotes: (id: string, notes: string) => send<{ message: string }>(`/sales/${id}/notes`, "PUT", { notes }),
  cancel: (id: string, reason: string) => send<{ message: string }>(`/sales/${id}/cancel`, "POST", { reason: reason || undefined }),
  /** Opens the receipt PDF in a new tab (opened first, inside the click, so pop-up blockers allow it). */
  async openReceipt(id: string, size: "full" | "small", tab?: Window | null): Promise<void> {
    const target = tab ?? window.open("", "_blank");
    const res = await fetch(`${API_BASE_URL}/sales/${id}/receipt?size=${size}`, { credentials: "include" });
    if (!res.ok) {
      target?.close();
      throw new ApiError("Could not open the receipt.", res.status);
    }
    const url = URL.createObjectURL(await res.blob());
    if (target) target.location.href = url;
    else window.location.assign(url);
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};
