import {
  DEFAULT_ROLE_PERMISSIONS,
  Role,
  modulesFromLegacyFlags,
  normalizeModulePermissions,
  type ModulePermissions,
} from "@biometric/shared";
import type { RolePermission } from "@biometric/db";

const cloneModules = (modules: ModulePermissions): ModulePermissions =>
  normalizeModulePermissions(modules);

/**
 * Effective permissions of a custom role: its own saved map. A module added after the
 * role was saved starts with no access until the Company Admin grants it.
 */
export function resolveCustomRoleModules(
  saved: Record<string, Record<string, boolean>> | null | undefined,
): ModulePermissions {
  return normalizeModulePermissions(saved ?? {});
}

/**
 * Effective per-module permissions of a role:
 * - COMPANY_ADMIN always has full access.
 * - A saved row with per-module data wins, with defaults filling modules it does not mention.
 * - A saved row that only has the old combined flags is converted once, on read.
 * - No row means the role defaults.
 */
export function resolveRoleModules(role: Role, row?: RolePermission | null): ModulePermissions {
  if (role === Role.COMPANY_ADMIN) return cloneModules(DEFAULT_ROLE_PERMISSIONS[Role.COMPANY_ADMIN]);
  // The plain Member login is the fixed self-service portal (own records via /mine routes),
  // so the server must not grant company lists the screen never shows. A saved row is ignored;
  // giving a member more is done with a custom role.
  if (role === Role.EMPLOYEE || role === Role.CUSTOMER) return cloneModules(DEFAULT_ROLE_PERMISSIONS[role]);

  const defaults = DEFAULT_ROLE_PERMISSIONS[role] ?? DEFAULT_ROLE_PERMISSIONS[Role.EMPLOYEE];
  if (!row) return cloneModules(defaults);

  if (Object.keys(row.permissions ?? {}).length > 0) {
    return normalizeModulePermissions(row.permissions, defaults);
  }

  return modulesFromLegacyFlags(
    {
      canManageStructure: row.can_manage_structure,
      canManageWorkforce: row.can_manage_workforce,
      canManageDevices: row.can_manage_devices,
      canManageShifts: row.can_manage_shifts,
      canApproveRequests: row.can_approve_requests,
      canExportReports: row.can_export_reports,
      canViewPunches: row.can_view_punches,
    },
    role,
  );
}
