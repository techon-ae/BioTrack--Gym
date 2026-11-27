import { users, eq, or } from "@biometric/db";
import type { ResolvedScope } from "@biometric/shared";
import { employeeWhere, inIds } from "../../common/scope/scope-filter";

/**
 * The accounts a person can see: those of their branches, or of employees in their reach.
 * Join `employees` on `users.employee_id` in the query that uses it.
 */
export function userWhere(scope: ResolvedScope): ReturnType<typeof eq> | undefined {
  if (scope.kind === "ALL") return undefined;
  return or(scope.kind === "BRANCHES" ? inIds(users.branch_id, scope.branchIds) : undefined, employeeWhere(scope));
}
