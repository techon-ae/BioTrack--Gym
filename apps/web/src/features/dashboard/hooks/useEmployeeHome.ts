import { useQuery } from "@tanstack/react-query";
import { localToday } from "@/lib/local-date";
import { attendanceApi } from "../../attendance/services/attendance.service";
import { attendanceKeys, useMyAttendance } from "../../attendance/hooks/useAttendance";
import { punchesApi } from "../../punches/services/punches.service";

const RECENT_PUNCHES = 6;

/**
 * Everything the employee home page shows, from the employee's own endpoints only:
 * today's shift and result, this month's totals, and the latest punches. No sample data.
 */
export function useEmployeeHome(enabled: boolean) {
  const today = localToday();
  const monthStart = `${today.slice(0, 8)}01`;

  const day = useQuery({
    queryKey: [...attendanceKeys.day("me", today)],
    queryFn: () => attendanceApi.myDay(today),
    enabled,
    refetchInterval: 60_000,
  });
  // One row is enough: the page summary and totals cover the whole month.
  const month = useMyAttendance({ from: monthStart, to: today, page: 1, pageSize: 1 });
  const punches = useQuery({
    queryKey: ["punches", "mine", "home"],
    queryFn: () => punchesApi.getPunches({ page: 1, pageSize: RECENT_PUNCHES, mine: true }),
    enabled,
    refetchInterval: 60_000,
  });

  return {
    today,
    day: day.data ?? null,
    month: month.data ?? null,
    punches: punches.data?.items ?? [],
    isLoading: day.isLoading || month.isLoading || punches.isLoading,
    error: day.error ?? month.error ?? punches.error ?? null,
  };
}
