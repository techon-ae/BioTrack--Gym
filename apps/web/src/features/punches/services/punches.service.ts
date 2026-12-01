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
  location: { lat: number; lng: number; accuracyM: number; distanceM: number | null; address?: string | null } | null;
  /** WEB punches: the branch's punching area, when it has one. */
  office: { lat: number; lng: number; radiusM: number } | null;
  /** A face check picture is still kept for this punch. */
  hasPicture: boolean;
  /** App punches: the person's own note. */
  remark?: string | null;
  timeZone: string | null;
}

export interface PunchPage {
  items: PunchItem[];
  total: number;
  page: number;
  pageSize: number;
}

export const PUNCHES_PAGE_SIZE = 25;

/** One of today's latest punches, as the dashboard shows it. */
export interface TodayPunch {
  id: number;
  pin: string | null;
  punchedAt: string;
  state: string;
  verifyMode: string | null;
  employeeName: string | null;
  employeeCode: string | null;
  departmentName: string | null;
  deviceName: string | null;
  branchName: string | null;
  timeZone: string | null;
}

export interface TodaySummary {
  punchCount: number;
  /** Different people who punched today. */
  presentCount: number;
  recent: TodayPunch[];
}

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
  /** Only punches made from the phone app. */
  appOnly?: boolean;
  /** One day ("YYYY-MM-DD"), in each branch's time zone. */
  day?: string;
}

export const punchesApi = {
  getPunches({ page, pageSize, branchId, mine, appOnly, day }: PunchQuery) {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (branchId) params.set("branchId", branchId);
    if (appOnly) params.set("source", "WEB");
    if (day) {
      params.set("fromDay", day);
      params.set("toDay", day);
    }
    return apiClient<PunchPage>(`${mine ? "/punches/mine" : "/punches"}?${params.toString()}`);
  },
  getToday(branchId?: string) {
    return apiClient<TodaySummary>(`/punches/today${branchId ? `?branchId=${branchId}` : ""}`);
  },
  clockStatus: () => apiClient<ClockStatus>("/punches/mine/clock"),
  clock: (body: { state: ClockState; lat?: number; lng?: number; accuracyM?: number }) =>
    apiClient<ClockResult>("/punches/mine/clock", { method: "POST", body: JSON.stringify(body) }),
};
