import type { EmployeeRecord } from "@biometric/shared";
import { API_BASE_URL } from "@/lib/api-client";

export const EMPLOYEE_STATUS_LABEL: Record<EmployeeRecord["status"], string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  TERMINATED: "Ended",
};

export const employeeName = (emp: EmployeeRecord) => `${emp.firstName} ${emp.lastName ?? ""}`.trim();

/** The photo's address (changes with the photo, so a new one is not hidden by the cache), or null. */
export const employeePhotoUrl = (emp: EmployeeRecord) =>
  emp.photoUpdatedAt ? `${API_BASE_URL}/employees/${emp.id}/photo?v=${new Date(emp.photoUpdatedAt).getTime()}` : null;
