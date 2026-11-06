import { apiClient } from "@/lib/api-client";

export interface PunchItem {
  id: number;
  pin: string | null;
  punchedAt: string;
  state: string;
  verifyMode: string | null;
  source: string;
  receivedAt: string;
  employeeId: string | null;
  employeeName: string | null;
  deviceId: string | null;
  deviceName: string | null;
  branchId: string | null;
  branchName: string | null;
}

export interface PunchPage {
  items: PunchItem[];
  total: number;
  page: number;
  pageSize: number;
}

export const PUNCHES_PAGE_SIZE = 25;

export interface PunchQuery {
  page: number;
  pageSize: number;
  branchId?: string;
}

export const punchesApi = {
  getPunches({ page, pageSize, branchId }: PunchQuery) {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (branchId) params.set("branchId", branchId);
    return apiClient<PunchPage>(`/punches?${params.toString()}`);
  },
};
