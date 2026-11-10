import { useMemo } from "react";
import { Role, type AuthUser, type ModuleKey } from "@biometric/shared";
import { createCan, resolveUserModules } from "../lib/permissions";

/** Which module a sidebar tab belongs to. Every tab has exactly one module. */
const TAB_MODULE: Record<string, ModuleKey> = {
  branches: "branches",
  departments: "departments",
  designations: "designations",
  employees: "employees",
  groups: "employee_groups",
  pins: "biometric_pins",
  devices: "devices",
  messages: "broadcasts",
  shifts: "shifts",
  breaks: "break_policies",
  daily: "daily_attendance",
  leaves: "leave_requests",
  overtime: "overtime_requests",
  punches: "punches",
  users: "users",
  audit: "audit_logs",
  rules: "policy_rules",
};

/** Tabs employees keep as read-only self-service views, whatever module rights say. */
const EMPLOYEE_SELF_SERVICE_TABS = new Set(["shifts", "breaks", "daily", "leaves", "overtime", "punches"]);

/**
 * Single place for "what may this user see/do" in the portal. Every check is one
 * module and one action (create / read / update / delete), never a shared flag.
 */
export function usePermissions(user: AuthUser | null, activeTab: string) {
  const role = (user?.role as Role) || Role.EMPLOYEE;
  const isMaster = role === Role.COMPANY_ADMIN;

  const modules = useMemo(() => resolveUserModules(user), [user]);
  const can = useMemo(() => createCan(user), [user]);

  // Rules & Holidays has its own page (Attendance), so it no longer opens Settings.
  const canOpenSettings = isMaster || can("users", "read") || can("audit_logs", "read");

  const isTabPermitted = useMemo(() => {
    if (isMaster) return true;
    if (activeTab === "permissions") return false;
    if (activeTab === "settings" || activeTab === "profile") return canOpenSettings;
    if (role === Role.EMPLOYEE && EMPLOYEE_SELF_SERVICE_TABS.has(activeTab)) return true;
    const module = TAB_MODULE[activeTab];
    return module ? can(module, "read") : true;
  }, [isMaster, role, can, canOpenSettings, activeTab]);

  return {
    role,
    isMaster,
    modules,
    can,
    isTabPermitted,
    canOpenSettings,
    /** Branch Admins can only manage devices in their own branch ("" = unrestricted). */
    deviceBranchLock: role === Role.BRANCH_ADMIN ? user?.branchId || "" : "",
  };
}
