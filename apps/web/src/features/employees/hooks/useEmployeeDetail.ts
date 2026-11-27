import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import type { EmployeeRecord } from "@biometric/shared";
import { ApiError } from "@/lib/api-client";
import { employeesApi } from "../services/employees.service";
import { employeesKeys } from "./useEmployees";

/**
 * One employee, kept current after an edit or transfer even when they are not on the list page.
 * `listed` is shown until the answer arrives. `onGone` runs when there is nobody to show: a wrong
 * address, a deleted employee, or one outside the person's access.
 */
export function useEmployeeDetail(employeeId: string, listed: EmployeeRecord | undefined, onGone: () => void) {
  const query = useQuery({
    queryKey: [...employeesKeys.detail, employeeId],
    queryFn: () => employeesApi.getEmployeeById(employeeId),
    placeholderData: listed,
    retry: false,
  });
  const gone = query.error instanceof ApiError && [400, 403, 404].includes(query.error.status);
  useEffect(() => {
    if (gone) onGone();
  }, [gone, onGone]);
  return { employee: query.data ?? listed, error: gone ? null : query.error };
}
