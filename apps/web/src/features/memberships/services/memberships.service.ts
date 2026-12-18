import { API_BASE_URL, ApiError, apiClient } from "@/lib/api-client";
import { downloadFile } from "@/lib/download-file";
import type { ExpiryFilter, SubscriptionStatus } from "@biometric/shared";
import { tr } from "@/i18n";

export interface MembershipRow {
  id: string;
  invoiceNumber: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  memberPhone: string | null;
  planId: string;
  planName: string;
  categoryName: string | null;
  branchId: string;
  branchName: string;
  trainerId: string | null;
  trainerName: string | null;
  startDate: string;
  endDate: string;
  status: SubscriptionStatus;
  permittedDays: number[] | null;
  visitLimit: number | null;
  visitsUsed: number;
  price: string;
  discountId: string | null;
  discountAmount: string;
  totalAmount: string;
  paidAmount: string;
  stoppedOn: string | null;
  stopDaysUsed: number;
  maxStopDays: number;
  renewedFromId: string | null;
  nextDueDate: string | null;
  notes: string | null;
  createdAt: string;
}

export interface MemberSummary {
  memberId: string;
  planName: string;
  endDate: string;
  status: SubscriptionStatus;
  /** Only while running: days including today. */
  daysLeft: number | null;
  /** Owed on all their memberships. */
  balance: string;
}

export interface MembershipPayment {
  id: string;
  amount: string;
  method: string;
  paidAt: string;
  reference: string | null;
  voidedAt: string | null;
}

export interface MembershipEvent {
  id: string;
  event: string;
  eventDate: string;
  oldEndDate: string | null;
  newEndDate: string | null;
  reason: string | null;
  by: string | null;
  createdAt: string;
}

export interface MembershipDetail extends MembershipRow {
  today: string;
  events: MembershipEvent[];
  payments: MembershipPayment[];
}

export interface MembershipPage {
  items: MembershipRow[];
  total: number;
  page: number;
  pageSize: number;
  today: string;
  counts: Record<ExpiryFilter, number>;
}

/** The advanced filter. Empty strings mean "any". */
export interface MembershipFilters {
  search: string;
  expiry: ExpiryFilter;
  status: string;
  branchId: string;
  planId: string;
  categoryId: string;
  trainerId: string;
  startFrom: string;
  startTo: string;
  endFrom: string;
  endTo: string;
  unpaid: boolean;
  /** Only money owed whose promised day has passed. */
  overdue?: boolean;
  /** Only each member's latest membership. */
  latest?: boolean;
  /** Only this member's memberships. */
  memberId?: string;
}

export interface Option {
  id: string;
  name: string;
}

/** A member found by the desk search. */
export interface MemberHit extends Option {
  code: string;
  phone: string | null;
  photoUpdatedAt: string | null;
  /** The text was exactly this member's card, User ID or member code. */
  exact: boolean;
}

export interface PaymentInput {
  paymentMethodId: string;
  amount: string;
  reference?: string;
  /** The day the rest is promised, while money is still owed. */
  nextDueDate?: string;
}

export interface MembershipTerms {
  trainerId: string | null;
  price?: string;
  discountId: string | null;
  extraDiscount?: string;
  permittedDays: number[] | null;
  notes: string | null;
}

export interface CreateMembershipInput extends MembershipTerms {
  memberId: string;
  planId: string;
  startDate: string;
  endDate?: string;
  payment?: PaymentInput;
  nextDueDate?: string;
}

export interface UpdateMembershipInput extends MembershipTerms {
  startDate: string;
  endDate: string;
}

export interface RenewMembershipInput extends MembershipTerms {
  planId?: string;
  startDate?: string;
  payment?: PaymentInput;
  nextDueDate?: string;
}

interface Saved {
  id: string;
  message: string;
}

/** The filter as a query string, leaving out what is not set. */
export function filterQuery(f: MembershipFilters, extra: Record<string, string | number> = {}): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...f, ...extra })) {
    if (value === "" || value === false || value === "ALL") continue;
    q.set(key, String(value));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

const post = <T>(path: string, body: unknown, method: "POST" | "PUT" = "POST") =>
  apiClient<T>(path, { method, body: JSON.stringify(body) });

export const membershipsApi = {
  list: (f: MembershipFilters, page: number, pageSize: number) =>
    apiClient<MembershipPage>(`/memberships${filterQuery(f, { page, pageSize })}`),
  detail: (id: string) => apiClient<MembershipDetail>(`/memberships/${id}`),
  /** Current membership and balance of the members on one page. */
  memberSummary: (ids: string[]) => apiClient<MemberSummary[]>(`/memberships/member-summary?ids=${ids.join(",")}`),
  memberOptions: (search: string, page = 1, pageSize = 20) =>
    apiClient<MemberHit[]>(`/memberships/member-options?search=${encodeURIComponent(search)}&page=${page}&pageSize=${pageSize}`),
  trainerOptions: () => apiClient<Option[]>("/memberships/trainer-options"),
  create: (input: CreateMembershipInput) => post<Saved & { invoiceNumber: string }>("/memberships", input),
  update: (id: string, input: UpdateMembershipInput) => post<Saved>(`/memberships/${id}`, input, "PUT"),
  renew: (id: string, input: RenewMembershipInput) => post<Saved & { invoiceNumber: string }>(`/memberships/${id}/renew`, input),
  stop: (id: string, reason: string) => post<Saved>(`/memberships/${id}/stop`, { reason: reason || undefined }),
  activate: (id: string) => post<Saved>(`/memberships/${id}/activate`, {}),
  cancel: (id: string, reason: string, refundPayments = false) => post<Saved>(`/memberships/${id}/cancel`, { reason: reason || undefined, refundPayments: refundPayments || undefined }),
  pay: (id: string, input: PaymentInput) => post<Saved>(`/memberships/${id}/payments`, input),
  exportExcel: (f: MembershipFilters) => downloadFile(`/memberships/export${filterQuery(f)}`, "memberships.xlsx"),
  /** Opens the invoice PDF in a new tab. */
  async openInvoice(id: string, size: "full" | "small"): Promise<void> {
    // The tab is opened first, inside the click, so pop-up blockers allow it.
    const tab = window.open("", "_blank");
    const res = await fetch(`${API_BASE_URL}/memberships/${id}/invoice?size=${size}`, { credentials: "include" });
    if (!res.ok) {
      tab?.close();
      throw new ApiError(tr("Could not open the invoice."), res.status);
    }
    const url = URL.createObjectURL(await res.blob());
    if (tab) tab.location.href = url;
    else window.location.assign(url);
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};
