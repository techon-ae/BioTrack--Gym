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
 * Effective permissions of a custom role: its own saved map, with its base role's
 * defaults filling any module added after the role was saved.
 */
export function resolveCustomRoleModules(
  baseRole: Role,
  saved: Record<string, Record<string, boolean>> | null | undefined,
): ModulePermissions {
  const defaults = DEFAULT_ROLE_PERMISSIONS[baseRole] ?? DEFAULT_ROLE_PERMISSIONS[Role.EMPLOYEE];
  return normalizeModulePermissions(saved ?? {}, defaults);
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
