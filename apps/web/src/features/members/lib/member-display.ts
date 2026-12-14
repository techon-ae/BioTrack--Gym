import type { MemberRecord } from "@biometric/shared";
import { API_BASE_URL } from "@/lib/api-client";

export const MEMBER_STATUS_LABEL: Record<MemberRecord["status"], string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  TERMINATED: "Ended",
};

export const memberName = (emp: MemberRecord) => `${emp.firstName} ${emp.lastName ?? ""}`.trim();

/** The photo's address (changes with the photo, so a new one is not hidden by the cache), or null. */
export const memberPhotoUrl = (emp: MemberRecord) =>
  emp.photoUpdatedAt ? `${API_BASE_URL}/members/${emp.id}/photo?v=${new Date(emp.photoUpdatedAt).getTime()}` : null;
