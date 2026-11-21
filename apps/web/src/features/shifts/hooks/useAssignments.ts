import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { shiftsApi, type AssignTarget, type EmployeeOption } from "../services/shifts.service";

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

export const useAssignmentsPage = (page: number, search: string, targetType?: AssignTarget) =>
  useQuery({
    queryKey: ["shifts", "assignments", page, search, targetType ?? "ALL"],
    queryFn: () => shiftsApi.getAssignments({ page, pageSize: ASSIGNMENTS_PAGE_SIZE, search, targetType }),
    placeholderData: keepPreviousData,
  });

export const useAssignmentTargets = () =>
  useQuery({
    queryKey: ["shifts", "assignment-targets"],
    queryFn: shiftsApi.getAssignmentTargets,
    staleTime: 60_000,
  });

/** A person in a search result. `unavailable` explains why they cannot be picked. */
export interface PersonOption extends EmployeeOption {
  hint?: string;
  unavailable?: string;
}

/** Where a picker searches: a cache key and the request. */
export interface PersonSource {
  key: string;
  /** `limit` asks for more than the usual 20 where the server allows it. */
  search: (q: string, limit?: number) => Promise<PersonOption[]>;
}

const SHIFT_PEOPLE: PersonSource = { key: "shifts-employee-options", search: shiftsApi.searchEmployees };

/** Server-side employee search (max 20 results). Empty text returns the first 20. */
export const useEmployeeSearch = (text: string, source: PersonSource = SHIFT_PEOPLE, limit?: number) => {
  const q = useDebounced(text.trim());
  return useQuery({
    queryKey: ["people-search", source.key, q, limit ?? 20],
    queryFn: () => source.search(q, limit),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
};
