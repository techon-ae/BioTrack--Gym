/**
 * Data access: whose data a signed-in person sees (pure functions, no database).
 *
 * A role says WHAT someone may do (the permission grid); data access says WHOSE data
 * they may do it on. It is set per account: everyone, chosen branches, chosen
 * departments, chosen groups, their own team, or only themselves.
 */
import type { Role } from "./enums.ts";

export const ACCESS_SCOPE_KINDS = ["ALL", "BRANCHES", "DEPARTMENTS", "GROUPS", "OWN_TEAM", "SELF"] as const;
export type AccessScopeKind = (typeof ACCESS_SCOPE_KINDS)[number];

export const ACCESS_SCOPE_LABEL: Record<AccessScopeKind, { label: string; hint: string }> = {
  ALL: { label: "Everyone", hint: "Every branch, department and person in the company." },
  BRANCHES: { label: "Chosen branches", hint: "Only people, devices and departments in the branches you pick." },
  DEPARTMENTS: { label: "Chosen departments", hint: "Only people in the departments you pick, in any branch." },
  GROUPS: { label: "Chosen groups", hint: "Only members of the member groups you pick." },
  OWN_TEAM: {
    label: "Their own team",
    hint: "The department of their linked member record. Follows them if they move department.",
  },
  SELF: { label: "Only themselves", hint: "Only their own records." },
};

/** Kinds that need a list of chosen branches, departments or groups. */
export const ACCESS_KINDS_WITH_ITEMS: readonly AccessScopeKind[] = ["BRANCHES", "DEPARTMENTS", "GROUPS"];

/** What an account sees when no data access was chosen for it (older accounts). */
export function defaultAccessKind(role: Role | string): AccessScopeKind {
  switch (role) {
    case "COMPANY_ADMIN":
    case "HR_ADMIN":
      return "ALL";
    case "BRANCH_ADMIN":
    case "TRAINER":
    case "MONITOR":
      return "BRANCHES";
    case "MANAGER":
      return "OWN_TEAM";
    default:
      return "SELF";
  }
}

/**
 * The built-in role a custom-role account is stored as, so older role-based screens
 * (member self-service, branch pickers) keep behaving sensibly for its reach.
 */
export function roleForAccessKind(kind: AccessScopeKind): Role {
  switch (kind) {
    case "ALL":
      return "HR_ADMIN";
    case "BRANCHES":
      return "BRANCH_ADMIN";
    case "SELF":
      return "EMPLOYEE";
    default:
      return "MANAGER";
  }
}

/** What a form sends: the kind, plus the chosen ids for BRANCHES / DEPARTMENTS / GROUPS. */
export interface AccessScopeInput {
  kind: AccessScopeKind;
  ids?: string[];
}

/** An account's access for display: the kind and the names of what was chosen. */
export interface AccessSummary {
  kind: AccessScopeKind;
  items: { id: string; name: string }[];
}

/** People-level filter: which members' records a person sees. */
export type MemberFilter =
  | { by: "ALL" }
  | { by: "BRANCH"; ids: string[] }
  | { by: "DEPARTMENT"; ids: string[] }
  | { by: "GROUP"; ids: string[] }
  | { by: "SELF"; id: string | null };

/**
 * Whose data a signed-in person sees, worked out once per request.
 * An empty list means "nothing", never "everything".
 */
export interface ResolvedScope {
  kind: AccessScopeKind;
  /** Branches whose branch-level data (devices, departments, broadcasts) they see; null = all. */
  branchIds: string[] | null;
  /** Branches where they may change branch-level data; null = all. Only Everyone and chosen branches can. */
  writableBranchIds: string[] | null;
  /** Which people's records they see. */
  members: MemberFilter;
}

export const FULL_SCOPE: ResolvedScope = {
  kind: "ALL",
  branchIds: null,
  writableBranchIds: null,
  members: { by: "ALL" },
};

/** "Everyone", "Abu Dhabi, Dubai", "Their own team (Sales)", "Only themselves". */
export function describeAccess(summary: AccessSummary): string {
  const names = summary.items.map((i) => i.name).join(", ");
  switch (summary.kind) {
    case "ALL":
      return "Everyone";
    case "SELF":
      return "Only themselves";
    case "OWN_TEAM":
      return names ? `Own team (${names})` : "Own team (no linked member)";
    default:
      return names || "Nothing chosen";
  }
}

/** Can this person see a member with these facts? Mirrors the database filter. */
export function memberInScope(
  scope: ResolvedScope,
  e: { id?: string | null; branchId: string; departmentId: string; groupIds?: readonly string[] }
): boolean {
  const f = scope.members;
  switch (f.by) {
    case "ALL":
      return true;
    case "BRANCH":
      return f.ids.includes(e.branchId);
    case "DEPARTMENT":
      return f.ids.includes(e.departmentId);
    case "GROUP":
      return (e.groupIds ?? []).some((g) => f.ids.includes(g));
    case "SELF":
      return Boolean(f.id) && e.id === f.id;
  }
}

/** May this person change branch-level data (device, department, broadcast) in every given branch? */
export function canWriteBranches(scope: ResolvedScope, branchIds: readonly string[]): boolean {
  const allowed = scope.writableBranchIds;
  return allowed === null || branchIds.every((id) => allowed.includes(id));
}

/** Company-wide changes (new branches, rules, retiring designations) need Everyone access. */
export const seesEveryone = (scope: ResolvedScope) => scope.kind === "ALL";
