import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import type { MemberRecord } from "@biometric/shared";
import { ApiError } from "@/lib/api-client";
import { membersApi } from "../services/members.service";
import { membersKeys } from "./useMembers";

/**
 * One member, kept current after an edit or transfer even when they are not on the list page.
 * `listed` is shown until the answer arrives. `onGone` runs when there is nobody to show: a wrong
 * address, a deleted member, or one outside the person's access.
 */
export function useMemberDetail(memberId: string, listed: MemberRecord | undefined, onGone: () => void) {
  const query = useQuery({
    queryKey: [...membersKeys.detail, memberId],
    queryFn: () => membersApi.getMemberById(memberId),
    placeholderData: listed,
    retry: false,
  });
  const gone = query.error instanceof ApiError && [400, 403, 404].includes(query.error.status);
  useEffect(() => {
    if (gone) onGone();
  }, [gone, onGone]);
  return { member: query.data ?? listed, error: gone ? null : query.error };
}
