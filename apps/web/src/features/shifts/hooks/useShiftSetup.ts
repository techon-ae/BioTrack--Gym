import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { shiftsApi } from "../services/shifts.service";

/**
 * The three setup lists of the Shifts page (breaks, time tables, shifts), plus how many
 * assignments exist (for the step bar). They are small and shared by several steps, so they live
 * in one place, refresh when the tab comes back into view, and reload together after any change.
 * A list the person may not read is not asked for.
 */
export function useShiftSetup(rights: { breaks: boolean; timeTables: boolean; shifts: boolean; assignments: boolean }) {
  const queryClient = useQueryClient();
  const common = { refetchOnWindowFocus: true, staleTime: 15_000 } as const;
  const breaks = useQuery({ queryKey: ["shifts", "breaks"], queryFn: shiftsApi.getBreaks, enabled: rights.breaks, ...common });
  const timeTables = useQuery({
    queryKey: ["shifts", "time-tables"],
    queryFn: shiftsApi.getTimeTables,
    enabled: rights.timeTables,
    ...common,
  });
  const shifts = useQuery({ queryKey: ["shifts", "list"], queryFn: shiftsApi.getShifts, enabled: rights.shifts, ...common });
  // Only the total is needed: one row is enough to get it.
  const assignments = useQuery({
    queryKey: ["shifts", "assignments", "count"],
    queryFn: () => shiftsApi.getAssignments({ page: 1, pageSize: 1 }),
    select: (page) => page.total,
    enabled: rights.assignments,
    ...common,
  });

  // Anything under "shifts" (lists, assignments, preview) depends on these, so refresh it all.
  const reload = useCallback(() => queryClient.invalidateQueries({ queryKey: ["shifts"] }), [queryClient]);

  return {
    breaks: breaks.data ?? [],
    timeTables: timeTables.data ?? [],
    shifts: shifts.data ?? [],
    assignmentCount: assignments.data ?? 0,
    isLoading: breaks.isLoading || timeTables.isLoading || shifts.isLoading,
    error: breaks.error ?? timeTables.error ?? shifts.error,
    reload,
  };
}
