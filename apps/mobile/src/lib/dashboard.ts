/** What the admin dashboard asks the server for. Each part loads only for people who may read it. */
import { useQuery } from "@tanstack/react-query";
import { deviceStatus } from "@biometric/shared";
import { api, query } from "./api";
import { addDays, today } from "./format";
import { createCan } from "./permissions";
import { useTeamAccess } from "./queries";
import { useSession } from "./session";

export interface OverviewDay {
  date: string;
  present: number;
  absent: number;
  notIn: number;
  leave: number;
  late: number;
  overtimeMinutes: number;
}

interface Overview {
  days: OverviewDay[];
  /** The last day of the range, per department. */
  departments: { name: string; present: number; total: number }[];
}

interface Device {
  id: string;
  name: string;
  branchName?: string | null;
  isActive: boolean;
  lastSeenAt: string | null;
  liveOnline?: boolean | null;
}

export interface TodayPunches {
  punchCount: number;
  presentCount: number;
  recent: { id: number; punchedAt: string; employeeName: string | null; deviceName: string | null; branchName?: string | null; timeZone: string | null }[];
}

const EMPTY: Omit<OverviewDay, "date"> = { present: 0, absent: 0, notIn: 0, leave: 0, late: 0, overtimeMinutes: 0 };

/** The last seven days, oldest first, with a row for days that have none. */
export function useWeek() {
  const access = useTeamAccess();
  const date = today();
  const result = useQuery({
    queryKey: ["attendance", "overview", date],
    queryFn: () => api<Overview>(`/attendance/overview${query({ from: addDays(date, -6), to: date })}`),
    enabled: access.attendance,
    refetchInterval: 60_000,
  });
  const data = result.data && {
    days: Array.from({ length: 7 }, (_, i) => addDays(date, i - 6)).map((day) => result.data.days.find((d) => d.date === day) ?? { date: day, ...EMPTY }),
    departments: result.data.departments,
  };
  return { ...result, data };
}

/** How many terminals are connected, and which are not. */
export function useDeviceHealth() {
  const { user } = useSession();
  const allowed = createCan(user)("devices", "read");
  const result = useQuery({ queryKey: ["devices", "health"], queryFn: () => api<Device[]>("/devices"), enabled: allowed, refetchInterval: 60_000 });
  const active = (result.data ?? []).filter((d) => d.isActive);
  const offline = active.filter((d) => deviceStatus(d.lastSeenAt, d.liveOnline) !== "ONLINE");
  return { allowed, loaded: result.data !== undefined, total: active.length, offline };
}

export function useTodayPunches() {
  const access = useTeamAccess();
  return useQuery({ queryKey: ["punches", "today"], queryFn: () => api<TodayPunches>("/punches/today"), enabled: access.punches, refetchInterval: 60_000 });
}
