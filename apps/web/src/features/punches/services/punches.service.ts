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
  /** MANUAL punches: status of the request behind it. It only counts while APPROVED. */
  requestStatus: string | null;
  /** MANUAL punches: the login that added the request behind it. */
  addedBy: string | null;
  /** WEB punches: where the phone was when it punched. */
  location: { lat: number; lng: number; accuracyM: number; distanceM: number | null } | null;
}

export interface PunchPage {
  items: PunchItem[];
  total: number;
  page: number;
  pageSize: number;
}

export const PUNCHES_PAGE_SIZE = 25;

export type ClockState = "CHECK_IN" | "CHECK_OUT";

export interface ClockStatus {
  mode: "OFF" | "BRANCH_AREA" | "ANYWHERE";
  ruleSetName: string | null;
  branchName: string;
  timeZone: string;
  areaReady: boolean;
  radiusM: number;
  lastPunch: { at: string; state: string; source: string } | null;
  next: ClockState;
}

export interface ClockResult {
  message: string;
  punchedAt: string;
  state: ClockState;
  distanceM: number | null;
}

export interface PunchQuery {
  page: number;
  pageSize: number;
  branchId?: string;
  /** Own punches only (any signed-in employee) instead of the company log. */
  mine?: boolean;
}

export const punchesApi = {
  getPunches({ page, pageSize, branchId, mine }: PunchQuery) {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (branchId) params.set("branchId", branchId);
    return apiClient<PunchPage>(`${mine ? "/punches/mine" : "/punches"}?${params.toString()}`);
  },
  clockStatus: () => apiClient<ClockStatus>("/punches/mine/clock"),
  clock: (body: { state: ClockState; lat?: number; lng?: number; accuracyM?: number }) =>
    apiClient<ClockResult>("/punches/mine/clock", { method: "POST", body: JSON.stringify(body) }),
};
