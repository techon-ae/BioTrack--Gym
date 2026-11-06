import { SetMetadata } from "@nestjs/common";
import type { Role, RolePermissionsConfig } from "@biometric/shared";

export type PermissionKey = Exclude<keyof RolePermissionsConfig, "role">;

export const PERMISSIONS_KEY = "access:permissions";
export const ROLES_KEY = "access:roles";

/** Caller needs ANY of the listed feature permissions (COMPANY_ADMIN always passes). */
export const RequirePermission = (...permissions: PermissionKey[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

/** Caller's role must be one of the listed roles. */
export const RequireRoles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
