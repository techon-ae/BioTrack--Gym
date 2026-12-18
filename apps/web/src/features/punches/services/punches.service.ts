import { apiClient } from "@/lib/api-client";

export interface PunchItem {
  id: number;
  pin: string | null;
  punchedAt: string;
  state: string;
  verifyMode: string | null;
  source: string;
  receivedAt: string;
  memberId: string | null;
  memberCode: string | null;
  mobile: string | null;
  cardNo: string | null;
  doorName: string | null;
  memberName: string | null;
  deviceId: string | null;
  deviceName: string | null;
  branchId: string | null;
  branchName: string | null;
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
  memberName: string | null;
  memberCode: string | null;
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
  /** Own punches only (any signed-in member) instead of the company log. */
  mine?: boolean;
  /** Only punches made from the phone app. */
  appOnly?: boolean;
  /** One day ("YYYY-MM-DD"), in each branch's time zone. */
  day?: string;
  search?: string;
  deviceId?: string;
  verifyMode?: string;
  source?: string;
}

/** A membership of the visitor on the Live Monitor. */
export interface VisitorMembership {
  planName: string;
  status: string;
  startDate: string;
  endDate: string;
  daysLeft: number | null;
  permittedDays: number[] | null;
  visitLimit: number | null;
  visitsUsed: number;
  owed: string;
}

export interface Visitor {
  punchId: number;
  punchedAt: string;
  timeZone: string | null;
  source: string;
  verifyMode: string | null;
  deviceName: string | null;
  doorName: string | null;
  branchName: string | null;
  memberId: string;
  memberName: string | null;
  memberCode: string | null;
  mobile: string | null;
  balance: string;
  memberships: VisitorMembership[];
  verdict: { allowed: boolean; reason: string | null; planName: string | null };
  birthdayToday: boolean;
}

export const punchesApi = {
  getPunches({ page, pageSize, branchId, mine, appOnly, day, search, deviceId, verifyMode, source }: PunchQuery) {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (branchId) params.set("branchId", branchId);
    if (appOnly) params.set("source", "WEB");
    if (search?.trim()) params.set("search", search.trim());
    if (deviceId) params.set("deviceId", deviceId);
    if (verifyMode) params.set("verifyMode", verifyMode);
    if (source) params.set("source", source);
    if (day) {
      params.set("fromDay", day);
      params.set("toDay", day);
    }
    return apiClient<PunchPage>(`${mine ? "/punches/mine" : "/punches"}?${params.toString()}`);
  },
  live: (branchId?: string) => apiClient<{ visitors: Visitor[] }>(`/punches/live${branchId ? `?branchId=${branchId}` : ""}`),
  memberOptions: (search: string, page = 1, pageSize = 20) =>
    apiClient<{ id: string; name: string }[]>(`/punches/member-options?search=${encodeURIComponent(search)}&page=${page}&pageSize=${pageSize}`),
  addManual: (body: { memberId: string; punchedAt?: string }) =>
    apiClient<{ message: string; warning: string | null }>("/punches/manual", { method: "POST", body: JSON.stringify(body) }),
  getToday(branchId?: string) {
    return apiClient<TodaySummary>(`/punches/today${branchId ? `?branchId=${branchId}` : ""}`);
  },
  clockStatus: () => apiClient<ClockStatus>("/punches/mine/clock"),
  clock: (body: { state: ClockState; lat?: number; lng?: number; accuracyM?: number }) =>
    apiClient<ClockResult>("/punches/mine/clock", { method: "POST", body: JSON.stringify(body) }),
};
