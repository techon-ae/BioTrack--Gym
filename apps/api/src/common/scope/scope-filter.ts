import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { daily_attendances, departments, employees, eq, inArray, sql } from "@biometric/db";
import { canWriteBranches, type ResolvedScope } from "@biometric/shared";
import type { UserResponseDto } from "../../modules/auth/dto/user-response.dto";

/**
 * The one place that turns a person's data access into query filters. Every module
 * uses these instead of its own role checks.
 */

/** The signed-in person's data access (set by JwtStrategy). */
export function scopeOf(user: UserResponseDto): ResolvedScope {
  if (!user.organizationId) throw new UnauthorizedException("User does not belong to an active company context.");
  // JwtStrategy always attaches the scope. If it is ever missing, refuse rather than show everyone.
  if (!user.scope) throw new UnauthorizedException("Your data access could not be worked out. Please sign in again.");
  return user.scope;
}

type AnyColumn = Parameters<typeof eq>[0];

/** `column IN (ids)`; undefined when there is no limit; always-false when the list is empty. */
export function inIds(column: AnyColumn, ids: string[] | null): ReturnType<typeof eq> | undefined {
  if (ids === null) return undefined;
  return ids.length ? inArray(column, ids) : sql`false`;
}

/** Branch-level data (devices, departments, broadcasts) the person may see. */
export const branchWhere = (scope: ResolvedScope, column: AnyColumn): ReturnType<typeof eq> | undefined =>
  inIds(column, scope.branchIds);

/**
 * People the person may see, as a condition on the `employees` table.
 * The queries using it read `employees` without an alias.
 */
export function employeeWhere(scope: ResolvedScope): ReturnType<typeof eq> | undefined {
  const f = scope.employees;
  switch (f.by) {
    case "ALL":
      return undefined;
    case "BRANCH":
      return inIds(employees.branch_id, f.ids);
    case "DEPARTMENT":
      return inIds(employees.department_id, f.ids);
    case "GROUP":
      return f.ids.length
        ? sql`"employees"."id" in (select m.employee_id from employee_group_members m where m.employee_group_id in (${sql.join(
            f.ids.map((id) => sql`${id}::uuid`),
            sql`, `
          )}))`
        : sql`false`;
    case "SELF":
      return f.id ? eq(employees.id, f.id) : sql`false`;
  }
}

/**
 * Saved days the person may see. A day belongs to the branch and department it was worked
 * in (copied onto the row), so after a transfer the old branch's admin keeps the days worked
 * there and the new branch's admin does not get them. Group membership has no history, and
 * SELF is one person, so those follow the employee. Queries using it join `employees`.
 */
export function dayWhere(scope: ResolvedScope): ReturnType<typeof eq> | undefined {
  const f = scope.employees;
  if (f.by === "BRANCH") return inIds(daily_attendances.branch_id, f.ids);
  if (f.by === "DEPARTMENT") return inIds(daily_attendances.department_id, f.ids);
  return employeeWhere(scope);
}

/** Departments the person may see: the chosen (or own) departments, else those in their branches. */
export function departmentWhere(scope: ResolvedScope): ReturnType<typeof eq> | undefined {
  if (scope.employees.by === "DEPARTMENT") return inIds(departments.id, scope.employees.ids);
  return inIds(departments.branch_id, scope.branchIds);
}

/** Branch-level changes (device, department, broadcast) need Everyone or those branches chosen. */
export function assertBranchesWritable(scope: ResolvedScope, ...branchIds: (string | null | undefined)[]) {
  const ids = branchIds.filter((id): id is string => Boolean(id));
  if (!canWriteBranches(scope, ids)) {
    throw new ForbiddenException("Your data access does not let you change this branch.");
  }
}

/** Company-wide changes (new branches, rules, retiring designations) need Everyone access. */
export function assertCompanyWide(scope: ResolvedScope, what: string) {
  if (scope.kind !== "ALL") {
    throw new ForbiddenException(`Only accounts that see the whole company can ${what}.`);
  }
}

/** Branch filter for a list: the asked branch if it is in reach, else the person's branches. */
export function narrowToBranch(scope: ResolvedScope, asked?: string | null): string[] | null {
  if (!asked) return scope.branchIds;
  if (scope.branchIds && !scope.branchIds.includes(asked)) return [];
  return [asked];
}
