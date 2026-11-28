import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import type { AttendancePage, DayCheck } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { attendanceApi, type AttendanceFilters, type RecalculatePayload } from "../services/attendance.service";
import { useLiveStatus } from "./useAttendanceLive";

export const attendanceKeys = {
  all: ["attendance"] as const,
  list: (f: AttendanceFilters) => ["attendance", "list", f] as const,
  mine: (f: Pick<AttendanceFilters, "from" | "to" | "status" | "page" | "pageSize">) => ["attendance", "mine", f] as const,
  day: (employeeId: string, date: string) => ["attendance", "day", employeeId, date] as const,
  queue: ["attendance", "queue"] as const,
  employees: (search: string) => ["attendance", "employee-options", search] as const,
};

/** Polling is only the backup: once a minute while the live stream is connected. */
const BACKUP_POLL_MS = 60_000;

/** The filters that decide which days an answer is about. Page, order and status only narrow the rows. */
const DAY_FILTERS = ["from", "to", "employeeId", "branchId", "departmentId", "attention", "late", "search"] as const;

/**
 * Keeps the old answer on screen while a new page, order or status loads. When the days themselves
 * change it is dropped, so one date's numbers never show under another date.
 */
const whileSameDays =
  <T>(filters: object) =>
  (previous: T | undefined, previousQuery?: { queryKey: readonly unknown[] }): T | undefined => {
    const before = previousQuery?.queryKey[2] as Record<string, unknown> | undefined;
    const now = filters as Record<string, unknown>;
    return before && DAY_FILTERS.every((key) => (before[key] ?? null) === (now[key] ?? null)) ? previous : undefined;
  };

/** Saved days for the filters. Live updates refresh it; without them it polls faster while days are being worked out. */
export function useAttendanceList(filters: AttendanceFilters, opts: { enabled: boolean; busy: boolean }) {
  const live = useLiveStatus();
  return useQuery({
    queryKey: attendanceKeys.list(filters),
    queryFn: () => attendanceApi.list(filters),
    enabled: opts.enabled,
    placeholderData: whileSameDays<AttendancePage>(filters),
    refetchInterval: live ? BACKUP_POLL_MS : opts.busy ? 5_000 : 60_000,
  });
}

/** The employee's own days. Live updates refresh it; the minute poll is the backup. */
export function useMyAttendance(filters: Pick<AttendanceFilters, "from" | "to" | "status" | "page" | "pageSize">) {
  return useQuery({
    queryKey: attendanceKeys.mine(filters),
    queryFn: () => attendanceApi.mine(filters),
    placeholderData: whileSameDays<AttendancePage>(filters),
    refetchInterval: 60_000,
  });
}

/** Work waiting in the background. Live updates refresh it; without them it polls quickly while anything is waiting. */
export function useAttendanceQueue(enabled: boolean) {
  const live = useLiveStatus();
  return useQuery({
    queryKey: attendanceKeys.queue,
    queryFn: attendanceApi.queue,
    enabled,
    refetchInterval: (q) => (live ? BACKUP_POLL_MS : q.state.data?.pending ? 4_000 : 30_000),
  });
}

/** Which day to explain. `employeeId` "me" reads the signed-in employee's own day. */
export type DayTarget = { employeeId: string; date: string };
export const MY_DAY = "me";

/**
 * One day explained. While the day is waiting in the queue the note clears by itself:
 * a live update refetches it the moment the day is saved, else it re-checks every 2 s.
 */
export function useDayCheck(target: DayTarget | null) {
  const live = useLiveStatus();
  return useQuery({
    queryKey: attendanceKeys.day(target?.employeeId ?? "", target?.date ?? ""),
    queryFn: () =>
      target!.employeeId === MY_DAY ? attendanceApi.myDay(target!.date) : attendanceApi.day(target!.employeeId, target!.date),
    enabled: target !== null,
    refetchInterval: (q) => (q.state.data?.queued ? (live ? 15_000 : 2_000) : false),
  });
}

/** Departments for the filter (only those the person can see), optionally of one branch. */
export function useAttendanceDepartments(branchId: string | null) {
  return useQuery({
    queryKey: ["attendance", "departments", branchId] as const,
    queryFn: () => attendanceApi.departments(branchId),
    staleTime: 5 * 60_000,
  });
}

/** `value` once it has stopped changing for `ms` (so typing does not fire a request per key). */
export function useDebouncedValue<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/** Employee picker: searches as the person types (debounced). */
export function useAttendanceEmployeeSearch(enabled: boolean) {
  const [text, setText] = useState("");
  const debounced = useDebouncedValue(text.trim());
  const query = useQuery({
    queryKey: attendanceKeys.employees(debounced),
    queryFn: () => attendanceApi.employeeOptions(debounced),
    enabled,
    staleTime: 30_000,
  });
  return { results: query.data ?? [], isLoading: query.isFetching, onSearchChange: setText };
}

export function useAttendanceMutations() {
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["attendance", "list"] });
    queryClient.invalidateQueries({ queryKey: attendanceKeys.queue });
  };

  const recalculateDay = useMutation({
    mutationFn: ({ employeeId, date }: { employeeId: string; date: string }) =>
      attendanceApi.recalculateDay(employeeId, date),
    onSuccess: (check: DayCheck) => {
      queryClient.setQueryData(attendanceKeys.day(check.employee.id, check.workDate), check);
      refresh();
      toast.success("Day recalculated.");
    },
    onError: (err) => toast.error(errorMessage(err, "Could not recalculate this day.")),
  });

  const recalculate = useMutation({
    mutationFn: (payload: RecalculatePayload) => attendanceApi.recalculate({ ...payload, dryRun: false }),
    onSuccess: ({ queued }) => {
      refresh();
      toast.success(
        queued === 0
          ? "Nothing to recalculate in that range."
          : `${queued} day${queued === 1 ? "" : "s"} queued. Results update in the next few seconds.`
      );
    },
    onError: (err) => toast.error(errorMessage(err, "Could not start the recalculation.")),
  });

  /** How many days a range would cover, without starting it (for the "are you sure?" step). */
  const estimate = useMutation({
    mutationFn: (payload: RecalculatePayload) => attendanceApi.recalculate({ ...payload, dryRun: true }),
    onError: (err) => toast.error(errorMessage(err, "Could not check that range.")),
  });

  /** "Try again" on a failed day: works it out now (it also leaves the failed list). */
  const retryDay = useMutation({
    mutationFn: ({ employeeId, date }: { employeeId: string; date: string }) =>
      attendanceApi.recalculateDay(employeeId, date),
    onSuccess: (check: DayCheck) => {
      queryClient.setQueryData(attendanceKeys.day(check.employee.id, check.workDate), check);
      refresh();
      toast.success("Day worked out again.");
    },
    onError: (err) => toast.error(errorMessage(err, "It failed again. Check the error shown.")),
  });

  return { recalculateDay, recalculate, estimate, retryDay };
}
