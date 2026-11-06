import { useMemo } from "react";
import {
  Role,
  DEFAULT_ROLE_PERMISSIONS,
  type AuthUser,
  type RolePermissionsConfig,
} from "@biometric/shared";

/**
 * Single place for "what may this user see/do" in the portal. These rules mirror
 * the API guards (PermissionsGuard / @RequireRoles), which remain the real
 * enforcement; the UI only hides what the server would reject.
 */
export function usePermissions(user: AuthUser | null, activeTab: string) {
  const role = (user?.role as Role) || Role.EMPLOYEE;
  const isMaster = role === Role.COMPANY_ADMIN;

  const perms = useMemo<RolePermissionsConfig>(
    () =>
      user?.permissions ?? {
        role,
        ...(DEFAULT_ROLE_PERMISSIONS[role] || DEFAULT_ROLE_PERMISSIONS[Role.EMPLOYEE]),
      },
    [user?.permissions, role],
  );

  const isTabPermitted = useMemo(() => {
    if (isMaster) return true;
    if (activeTab === "branches" || activeTab === "departments" || activeTab === "designations") {
      return perms.canManageStructure;
    }
    if (activeTab === "employees" || activeTab === "groups" || activeTab === "pins") {
      return role !== Role.EMPLOYEE && perms.canManageWorkforce;
    }
    if (activeTab === "devices" || activeTab === "messages") {
      return perms.canManageDevices;
    }
    if (activeTab === "shifts" && role !== Role.EMPLOYEE) {
      // Employees keep the read-only "My Shift Schedule" placeholder.
      return perms.canManageShifts;
    }
    if (
      activeTab === "settings" ||
      activeTab === "users" ||
      activeTab === "permissions" ||
      activeTab === "audit" ||
      activeTab === "rules" ||
      activeTab === "profile"
    ) {
      if (activeTab === "permissions" || activeTab === "audit") {
        return isMaster;
      }
      return role === Role.HR_ADMIN || role === Role.BRANCH_ADMIN;
    }
    return true;
  }, [isMaster, role, perms, activeTab]);

  return {
    role,
    isMaster,
    perms,
    isTabPermitted,
    /** May read the employee directory and groups (managers need it for approvals). */
    canViewWorkforce: isMaster || perms.canManageWorkforce || perms.canApproveRequests,
    /** May open the user accounts / policy screens. */
    canManageAccounts: isMaster || role === Role.HR_ADMIN || role === Role.BRANCH_ADMIN,
    canManageDevices: isMaster || perms.canManageDevices,
    /** Branch Admins can only manage devices in their own branch ("" = unrestricted). */
    deviceBranchLock: role === Role.BRANCH_ADMIN ? user?.branchId || "" : "",
  };
}
