import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { REQUEST_MODULE, Role, hasPermission, type CrudAction, type RequestType } from "@biometric/shared";
import { employees, eq, and } from "@biometric/db";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import type { DatabaseService } from "../../database/database.service";

/** Whose requests a person may see and decide. */
export type RequestScope =
  | { kind: "company" }
  | { kind: "branch"; branchId: string }
  | { kind: "department"; departmentId: string };

/** The signed-in person, as the requests service needs them. */
export interface RequestActor {
  id: string;
  role: string;
  organizationId: string;
  branchId: string | null;
  employeeId: string | null;
  user: UserResponseDto;
}

export function toActor(user: UserResponseDto): RequestActor {
  if (!user.organizationId) throw new UnauthorizedException("User does not belong to an active company context.");
  return {
    id: user.id,
    role: user.role,
    organizationId: user.organizationId,
    branchId: user.branchId ?? null,
    employeeId: user.employeeId ?? null,
    user,
  };
}

/** True when the person holds `action` on the module of this request type. */
export function can(actor: RequestActor, type: RequestType, action: CrudAction): boolean {
  if (actor.role === Role.COMPANY_ADMIN) return true;
  return hasPermission(actor.user.permissions?.modules, REQUEST_MODULE[type], action);
}

export function assertCan(actor: RequestActor, type: RequestType, action: CrudAction): void {
  if (!can(actor, type, action)) {
    throw new ForbiddenException("You do not have permission to perform this action.");
  }
}

/**
 * Company and HR admins: the whole company. Branch admins: their branch. Managers:
 * the department of their own employee record (they are department heads).
 */
export async function scopeFor(db: DatabaseService["db"], actor: RequestActor): Promise<RequestScope> {
  if (actor.role === Role.BRANCH_ADMIN) {
    if (!actor.branchId) throw new ForbiddenException("Branch Admin account is not assigned to a branch.");
    return { kind: "branch", branchId: actor.branchId };
  }
  if (actor.role === Role.MANAGER) {
    if (!actor.employeeId) {
      throw new ForbiddenException("Your manager account is not linked to an employee, so it has no department.");
    }
    const [me] = await db
      .select({ departmentId: employees.department_id })
      .from(employees)
      .where(and(eq(employees.id, actor.employeeId), eq(employees.organization_id, actor.organizationId)));
    if (!me) throw new ForbiddenException("Your linked employee record was not found.");
    return { kind: "department", departmentId: me.departmentId };
  }
  return { kind: "company" };
}

/** WHERE condition on the employees table for a scope (undefined = no limit). */
export function scopeCondition(scope: RequestScope): ReturnType<typeof eq> | undefined {
  if (scope.kind === "branch") return eq(employees.branch_id, scope.branchId);
  if (scope.kind === "department") return eq(employees.department_id, scope.departmentId);
  return undefined;
}
