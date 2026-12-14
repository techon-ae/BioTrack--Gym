import {
  departments,
  member_group_members,
  members,
  user_access_items,
  and,
  eq,
  inArray,
  type Database,
} from "@biometric/db";
import { FULL_SCOPE, defaultAccessKind, type AccessScopeKind, type ResolvedScope } from "@biometric/shared";

export interface ScopeSubject {
  id: string;
  organizationId: string;
  role: string;
  branchId: string | null;
  memberId: string | null;
  accessScope: AccessScopeKind | null;
}

const unique = (ids: (string | null)[]) => [...new Set(ids.filter((id): id is string => Boolean(id)))];

/**
 * Whose data a signed-in person sees, worked out once per request (JwtStrategy) and on login.
 * Company Admin always sees everyone. An account without a chosen access gets its role's
 * default, so older accounts behave exactly as before.
 */
export async function resolveScope(db: Database, u: ScopeSubject): Promise<ResolvedScope> {
  if (u.role === "COMPANY_ADMIN") return FULL_SCOPE;
  const kind = u.accessScope ?? defaultAccessKind(u.role);
  if (kind === "ALL") return FULL_SCOPE;

  const items =
    u.accessScope && (kind === "BRANCHES" || kind === "DEPARTMENTS" || kind === "GROUPS")
      ? await db
          .select({
            branchId: user_access_items.branch_id,
            departmentId: user_access_items.department_id,
            groupId: user_access_items.member_group_id,
          })
          .from(user_access_items)
          .where(and(eq(user_access_items.user_id, u.id), eq(user_access_items.organization_id, u.organizationId)))
      : [];

  const branchesOfDepartments = async (ids: string[]) =>
    ids.length
      ? unique(
          (
            await db
              .select({ branchId: departments.branch_id })
              .from(departments)
              .where(and(inArray(departments.id, ids), eq(departments.organization_id, u.organizationId)))
          ).map((r) => r.branchId)
        )
      : [];

  switch (kind) {
    case "BRANCHES": {
      // An older Branch Admin (no chosen access) keeps its one branch.
      const ids = u.accessScope ? unique(items.map((i) => i.branchId)) : unique([u.branchId]);
      return { kind, branchIds: ids, writableBranchIds: ids, members: { by: "BRANCH", ids } };
    }
    case "DEPARTMENTS": {
      const ids = unique(items.map((i) => i.departmentId));
      return {
        kind,
        branchIds: await branchesOfDepartments(ids),
        writableBranchIds: [],
        members: { by: "DEPARTMENT", ids },
      };
    }
    case "OWN_TEAM": {
      const [me] = u.memberId
        ? await db
            .select({ departmentId: members.department_id, branchId: members.branch_id })
            .from(members)
            .where(and(eq(members.id, u.memberId), eq(members.organization_id, u.organizationId)))
        : [];
      const ids = me ? [me.departmentId] : [];
      return {
        kind,
        branchIds: me ? [me.branchId] : [],
        writableBranchIds: [],
        members: { by: "DEPARTMENT", ids },
      };
    }
    case "GROUPS": {
      const ids = unique(items.map((i) => i.groupId));
      const memberBranches = ids.length
        ? unique(
            (
              await db
                .select({ branchId: members.branch_id })
                .from(member_group_members)
                .innerJoin(members, eq(member_group_members.member_id, members.id))
                .where(
                  and(
                    inArray(member_group_members.member_group_id, ids),
                    eq(member_group_members.organization_id, u.organizationId)
                  )
                )
            ).map((r) => r.branchId)
          )
        : [];
      return { kind, branchIds: memberBranches, writableBranchIds: [], members: { by: "GROUP", ids } };
    }
    default: {
      // SELF: only their own records (nobody when no member record is linked).
      const [me] = u.memberId
        ? await db
            .select({ branchId: members.branch_id })
            .from(members)
            .where(and(eq(members.id, u.memberId), eq(members.organization_id, u.organizationId)))
        : [];
      return {
        kind: "SELF",
        branchIds: me ? [me.branchId] : [],
        writableBranchIds: [],
        members: { by: "SELF", id: me ? u.memberId : null },
      };
    }
  }
}
