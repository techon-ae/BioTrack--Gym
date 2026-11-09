import {
  DEFAULT_ROLE_PERMISSIONS,
  Role,
  fullAccess,
  hasPermission,
  MODULE_KEYS,
  type AuthUser,
  type CrudAction,
  type ModuleKey,
  type ModulePermissions,
} from "@biometric/shared";

export type CanFn = (module: ModuleKey, action: CrudAction) => boolean;

/** Effective per-module rights of a user: the saved role settings, else the role defaults. */
export function resolveUserModules(user: AuthUser | null | undefined): ModulePermissions {
  const role = (user?.role as Role) || Role.EMPLOYEE;
  if (role === Role.COMPANY_ADMIN) {
    return Object.fromEntries(MODULE_KEYS.map((key) => [key, fullAccess()])) as ModulePermissions;
  }
  return user?.permissions?.modules ?? DEFAULT_ROLE_PERMISSIONS[role] ?? DEFAULT_ROLE_PERMISSIONS[Role.EMPLOYEE];
}

/**
 * Returns can(module, action). The API stays the real enforcement; the UI only
 * hides what the server would reject.
 */
export function createCan(user: AuthUser | null | undefined): CanFn {
  const modules = resolveUserModules(user);
  return (module, action) => hasPermission(modules, module, action);
}
