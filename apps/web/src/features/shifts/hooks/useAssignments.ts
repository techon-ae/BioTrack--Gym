import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { shiftsApi } from "../services/shifts.service";

export const ASSIGNMENTS_PAGE_SIZE = 20;

/** Returns `value` after it has stopped changing for `delayMs`. */
export function useDebounced<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

export const useAssignmentsPage = (page: number, search: string) =>
  useQuery({
    queryKey: ["shifts", "assignments", page, search],
    queryFn: () => shiftsApi.getAssignments({ page, pageSize: ASSIGNMENTS_PAGE_SIZE, search }),
    placeholderData: keepPreviousData,
  });

export const useAssignmentTargets = () =>
  useQuery({
    queryKey: ["shifts", "assignment-targets"],
    queryFn: shiftsApi.getAssignmentTargets,
    staleTime: 60_000,
  });

/** Server-side employee search (max 20 results). Empty text returns the first 20. */
export const useEmployeeSearch = (text: string) => {
  const q = useDebounced(text.trim());
  return useQuery({
    queryKey: ["shifts", "employee-options", q],
    queryFn: () => shiftsApi.searchEmployees(q),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
};
