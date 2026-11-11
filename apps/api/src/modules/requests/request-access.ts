import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import {
  FULL_SCOPE,
  REQUEST_MODULE,
  Role,
  hasPermission,
  type CrudAction,
  type RequestType,
  type ResolvedScope,
} from "@biometric/shared";
import type { eq } from "@biometric/db";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import type { DatabaseService } from "../../database/database.service";
import { employeeWhere } from "../../common/scope/scope-filter";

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
 * Whose requests a person may see and decide: the people within their data access
 * (a Manager's default is their own department, a Branch Admin's their branch).
 */
export async function scopeFor(_db: DatabaseService["db"], actor: RequestActor): Promise<ResolvedScope> {
  return actor.user.scope ?? FULL_SCOPE;
}

/** WHERE condition on the employees table for a scope (undefined = no limit). */
export function scopeCondition(scope: ResolvedScope): ReturnType<typeof eq> | undefined {
  return employeeWhere(scope);
}
