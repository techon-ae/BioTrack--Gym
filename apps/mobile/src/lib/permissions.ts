import {
  DEFAULT_ROLE_PERMISSIONS,
  MODULE_KEYS,
  REQUEST_MODULE,
  Role,
  fullAccess,
  hasPermission,
  type AuthUser,
  type CrudAction,
  type ModuleKey,
  type ModulePermissions,
  type RequestType,
} from "@biometric/shared";

/** The same rules as the web app (features/auth/lib/permissions.ts). The API is the real check. */
export function createCan(user: AuthUser | null) {
  const role = user?.role ?? Role.EMPLOYEE;
  const modules: ModulePermissions =
    role === Role.COMPANY_ADMIN
      ? (Object.fromEntries(MODULE_KEYS.map((key) => [key, fullAccess()])) as ModulePermissions)
      : (user?.permissions?.modules ?? DEFAULT_ROLE_PERMISSIONS[role]);
  return (module: ModuleKey, action: CrudAction) => hasPermission(modules, module, action);
}

/** The request types this person may approve or reject. A plain Employee login: none. */
export function decidableTypes(user: AuthUser | null): RequestType[] {
  if (!user || (user.role === Role.EMPLOYEE && !user.customRoleId)) return [];
  const can = createCan(user);
  return (Object.keys(REQUEST_MODULE) as RequestType[]).filter((type) => can(REQUEST_MODULE[type], "update"));
}
