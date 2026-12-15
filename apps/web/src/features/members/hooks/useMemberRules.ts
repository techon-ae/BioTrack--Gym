import { useQuery } from "@tanstack/react-query";
import { membersApi, type MemberFormRules } from "../services/members.service";

/** Until the rules arrive (or when they cannot be read) nothing is automatic or required: the server still decides. */
export const NO_RULES: MemberFormRules = { autoMemberCode: false, memberCodePrefix: "", autoCardNo: false, requireMobile: false, requireReferenceNo: false };

/** The gym's rules for the member form, cached across both forms. */
export function useMemberRules(enabled = true): MemberFormRules {
  const query = useQuery({ queryKey: ["members", "form-rules"], queryFn: membersApi.formRules, enabled, staleTime: 60_000 });
  return query.data ?? NO_RULES;
}
