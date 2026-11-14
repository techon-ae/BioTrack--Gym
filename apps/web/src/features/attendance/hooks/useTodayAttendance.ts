import { useMemo } from "react";
import type { DayStatus } from "@biometric/shared";
import { today } from "../lib/dates";
import { useAttendanceList } from "./useAttendance";
import { useAttendanceLive } from "./useAttendanceLive";

export interface TodayAttendance {
  /** Worked the day, by the attendance rules (a person who punched and left early is not counted here). */
  present: number;
  halfDay: number;
  /** Punched in but no usable check-out yet (still at work, or forgot to punch out). */
  incomplete: number;
  absent: number;
  leave: number;
  lateDays: number;
}

const count = (summary: Partial<Record<DayStatus, number>> | undefined, status: DayStatus) => summary?.[status] ?? 0;

/**
 * Today's attendance for the dashboard, from the attendance engine's day results (not from raw
 * punches), live. Null until it has loaded, or when the person may not read attendance.
 */
export function useTodayAttendance({ enabled, branchId }: { enabled: boolean; branchId: string | null }): TodayAttendance | null {
  const day = today();
  useAttendanceLive("team", enabled);
  const list = useAttendanceList(
    { from: day, to: day, status: null, branchId, departmentId: null, attention: false, search: null, sort: "name:asc", page: 1, pageSize: 1 },
    { enabled, busy: false }
  );
  return useMemo(() => {
    if (!enabled || !list.data) return null;
    const s = list.data.summary;
    return {
      present: count(s, "PRESENT"),
      halfDay: count(s, "HALF_DAY"),
      incomplete: count(s, "INCOMPLETE"),
      absent: count(s, "ABSENT"),
      leave: count(s, "LEAVE"),
      lateDays: list.data.totals.lateDays,
    };
  }, [enabled, list.data]);
}
