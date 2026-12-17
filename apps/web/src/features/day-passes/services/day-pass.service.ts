import { apiClient } from "@/lib/api-client";

export interface DayPassInput {
  branchId: string;
  amount: string;
  paymentMethodId: string;
  memberId?: string | null;
  name?: string;
  mobile?: string;
  reference?: string;
}

export const dayPassApi = {
  /** The fee used last time, or null before the first single entry. */
  fee: () => apiClient<{ price: string | null }>("/day-pass"),
  sell: (input: DayPassInput) => apiClient<{ id: string; number: string; message: string }>("/day-pass", { method: "POST", body: JSON.stringify(input) }),
};

export interface DayPassRow {
  id: string;
  number: string;
  date: string;
  branchName: string;
  /** Name and mobile typed at the desk (empty for a walk-in with none). */
  details: string;
  method: string;
  total: string;
  cancelled: boolean;
  createdAt: string;
}

export interface DayPassPage {
  items: DayPassRow[];
  total: number;
  page: number;
  pageSize: number;
  from: string;
  to: string;
  summary: { count: number; cancelled: number; amount: string; methods: { name: string; amount: string }[] };
}

export interface DayPassFilters {
  from: string;
  to: string;
  branchId: string;
  search: string;
}

export const listDayPasses = (f: DayPassFilters, page: number, pageSize: number) => {
  const q = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
  return apiClient<DayPassPage>(`/day-pass/list?${q.toString()}`);
};
