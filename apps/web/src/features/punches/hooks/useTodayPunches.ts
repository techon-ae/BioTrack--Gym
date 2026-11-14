import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { punchesApi, type TodayPunch } from "../services/punches.service";
import { usePunchesLive } from "./usePunchesLive";

interface UseTodayPunchesOptions {
  /** Only fetch when the user may read collected punches. */
  enabled: boolean;
  /** Resolved id of the header branch filter ("ALL" -> null). */
  branchId: string | null;
}

/** Today's punch count, people who punched, and latest punches for the dashboard, live. */
export function useTodayPunches({ enabled, branchId }: UseTodayPunchesOptions) {
  // New punches refetch this at once (same stream as the punch log); the interval is the backup.
  usePunchesLive(enabled);

  const query = useQuery({
    queryKey: ["punches", "today", branchId],
    queryFn: () => punchesApi.getToday(branchId ?? undefined),
    enabled,
    refetchInterval: enabled ? 60_000 : false,
  });

  return useMemo(
    () => ({
      punchCount: query.data?.punchCount ?? 0,
      presentCount: query.data?.presentCount ?? 0,
      recent: query.data?.recent ?? ([] as TodayPunch[]),
      isLoading: query.isLoading,
    }),
    [query.data, query.isLoading]
  );
}
