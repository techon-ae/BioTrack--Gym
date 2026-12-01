import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { AttendancePage, DayCheck, PendingCounts, PunchState, RequestPage } from "@biometric/shared";
import { api, query } from "./api";
import { createCan, decidableTypes } from "./permissions";
import { useSession } from "./session";

export interface PunchItem {
  id: number;
  punchedAt: string;
  state: PunchState;
  source: string;
  deviceName: string | null;
  requestStatus: string | null;
  /** App punches: where the phone was. */
  location?: { lat: number; lng: number; accuracyM: number; distanceM: number | null; address?: string | null } | null;
  /** App punches: the person's own note. */
  remark?: string | null;
  office?: { lat: number; lng: number; radiusM: number } | null;
  employeeName?: string | null;
  timeZone?: string | null;
}

export interface Page<I> {
  items: I[];
  total: number;
  page: number;
  pageSize: number;
}

/** Pages loaded one after another as the person scrolls. */
export function usePaged<P extends Page<unknown>>(key: unknown[], fetchPage: (page: number) => Promise<P>, enabled = true) {
  const result = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last: P) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    enabled,
  });
  const items: P["items"][number][] | undefined = result.data?.pages.flatMap((p) => p.items);
  return { ...result, items };
}

// In the three below, employeeId null means the signed-in person's own records.

export const useDay = (employeeId: string | null, date: string, enabled = true) =>
  useQuery({
    queryKey: ["day", employeeId, date],
    queryFn: () => api<DayCheck>(employeeId ? `/attendance/day${query({ employeeId, date })}` : `/attendance/mine/day${query({ date })}`),
    enabled,
    refetchInterval: 60_000,
  });

export const useAttendance = (employeeId: string | null, from: string, to: string) =>
  useQuery({
    queryKey: ["attendance", employeeId, from, to],
    // A month is at most 31 rows: one page holds it.
    queryFn: () => api<AttendancePage>(`${employeeId ? "/attendance" : "/attendance/mine"}${query({ employeeId, from, to, page: 1, pageSize: 62 })}`),
  });

export const usePunches = (employeeId: string | null, pageSize: number, enabled = true) =>
  usePaged<Page<PunchItem>>(
    ["punches", employeeId, pageSize],
    (page) => api(`${employeeId ? "/punches" : "/punches/mine"}${query({ employeeId, page, pageSize })}`),
    enabled
  );

/** The person's own requests, or (approvals) everyone's they may see. */
export const useRequestList = (mine: boolean, status: string) =>
  usePaged(["requests", mine, status], (page) => api<RequestPage>(`${mine ? "/requests/mine" : "/requests"}${query({ status, page, pageSize: 25 })}`));

/** Requests waiting that this person may decide. */
export function usePendingApprovals() {
  const { user } = useSession();
  const types = decidableTypes(user);
  const counts = useQuery({
    queryKey: ["requests", "pending-counts"],
    queryFn: () => api<PendingCounts>("/requests/pending-counts"),
    enabled: types.length > 0,
    refetchInterval: 60_000,
  });
  return { canDecide: types.length > 0, count: types.reduce((sum, t) => sum + (counts.data?.[t] ?? 0), 0) };
}

/** What the signed-in person may see about other people. The API is the real check. */
export function useTeamAccess() {
  const { user } = useSession();
  const can = createCan(user);
  const access = {
    approvals: decidableTypes(user).length > 0,
    attendance: can("daily_attendance", "read"),
    punches: can("punches", "read"),
    reports: can("reports", "read"),
  };
  return { ...access, any: Object.values(access).some(Boolean) };
}
