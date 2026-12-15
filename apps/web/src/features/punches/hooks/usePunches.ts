import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { punchesApi, PUNCHES_PAGE_SIZE } from "../services/punches.service";
import { usePunchesLive } from "./usePunchesLive";
import { tr } from "@/i18n";

interface UsePunchesOptions {
  /** Only fetch when the user may read collected punches. */
  enabled: boolean;
  /** Resolved id of the header branch filter ("ALL" -> null). */
  branchId: string | null;
  /** True when the user may only see their own punches. */
  mine: boolean;
  /** Person Log filters (staff only). */
  filters?: { search?: string; deviceId?: string; verifyMode?: string; source?: string; day?: string };
}

/** Collected punches, newest first, paged on the server (the table can grow very large). */
export function usePunches({ enabled, branchId, mine, filters }: UsePunchesOptions) {
  const [page, setPage] = useState(1);

  // New punches show up as they happen; the interval below is only the backup.
  usePunchesLive(enabled);

  // A different branch is a different list: go back to its first page.
  const filterKey = JSON.stringify(filters ?? {});
  useEffect(() => setPage(1), [branchId, filterKey]);

  const query = useQuery({
    queryKey: ["punches", { page, branchId, mine, filterKey }],
    queryFn: () =>
      punchesApi.getPunches({ page, pageSize: PUNCHES_PAGE_SIZE, branchId: mine ? undefined : (branchId ?? undefined), mine, ...(mine ? {} : filters) }),
    enabled,
    placeholderData: keepPreviousData,
    // Punches arrive continuously: refresh every 30 s while the screen is open.
    refetchInterval: enabled ? 30_000 : false,
  });

  useEffect(() => {
    if (query.error) toast.error(errorMessage(query.error, tr("Failed to load punches.")));
  }, [query.error]);

  return {
    punches: query.data?.items ?? [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    pagination: {
      page,
      pageSize: PUNCHES_PAGE_SIZE,
      total: query.data?.total ?? 0,
      onPageChange: setPage,
    },
  };
}
