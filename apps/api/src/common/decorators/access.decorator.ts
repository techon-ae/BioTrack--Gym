import { SetMetadata } from "@nestjs/common";
import type { CrudAction, ModuleKey, Role } from "@biometric/shared";

/** One right on one module, for example ["departments", "create"]. */
export type PermissionKey = readonly [ModuleKey, CrudAction];

export const PERMISSIONS_KEY = "access:permissions";
export const ROLES_KEY = "access:roles";

/**
 * Caller needs ANY of the listed module rights (COMPANY_ADMIN always passes).
 * Each right is one module and one action, never a shared flag.
 */
export const RequirePermission = (...permissions: PermissionKey[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

/** Read right on ANY of these modules, e.g. a list several pages use as a picker. */
export const RequireReadOfAny = (modules: readonly ModuleKey[]) =>
  RequirePermission(...modules.map((m): PermissionKey => [m, "read"]));

/** Caller's role must be one of the listed roles. */
export const RequireRoles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
