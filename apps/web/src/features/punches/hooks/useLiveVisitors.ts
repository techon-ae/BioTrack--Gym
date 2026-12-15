import { useQuery } from "@tanstack/react-query";
import { punchesApi } from "../services/punches.service";
import { usePunchesLive } from "./usePunchesLive";

/** The latest visitors for the Live Monitor, refreshed the moment a terminal sends a punch. */
export function useLiveVisitors(enabled: boolean, branchId: string | null) {
  usePunchesLive(enabled);
  const query = useQuery({
    queryKey: ["punches", "live", { branchId }],
    queryFn: () => punchesApi.live(branchId ?? undefined),
    enabled,
    // The stream is the main signal; this only covers a broken connection.
    refetchInterval: enabled ? 15_000 : false,
  });
  return { visitors: query.data?.visitors ?? [], isLoading: query.isLoading, error: query.error };
}
