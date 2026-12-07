import { useMemo } from "react";
import { Role, type AuthUser, type ModuleKey } from "@biometric/shared";
import { createCan, resolveUserModules, type CanFn } from "../lib/permissions";

/** Which module a sidebar tab belongs to. Every tab has exactly one module. */
const TAB_MODULE: Record<string, ModuleKey> = {
  branches: "branches",
  departments: "departments",
  designations: "designations",
  employees: "employees",
  groups: "employee_groups",
  pins: "biometric_pins",
  devices: "devices",
  shifts: "shifts",
  daily: "daily_attendance",
  punches: "punches",
  users: "users",
  audit: "audit_logs",
  rules: "policy_rules",
  holidays: "policy_rules",
  leave: "leave_requests",
  // The alert log reports on the rule set limits, so it follows the rules right (as its API does).
  alerts: "policy_rules",
  reports: "reports",
  payroll: "payroll",
};

/** The five request kinds; the Requests page opens when any one of them can be read. */
export const REQUEST_MODULES = ["manual_logs", "leave_requests", "overtime_requests", "training_requests", "shift_change_requests"] as const;

/** The Shifts page holds four modules (breaks, time tables, shifts, assignments); any one opens it. */
export const SHIFT_PAGE_MODULES = ["break_policies", "timetables", "shifts", "shift_assignments"] as const;

export const canReadAny = (can: CanFn, modules: readonly ModuleKey[]) => modules.some((m) => can(m, "read"));

/**
 * The employee portal: the only pages a plain Employee login can open, whatever module
 * rights say. Everything is about their own records.
 */
export const EMPLOYEE_PORTAL_TABS = new Set(["dashboard", "punches", "daily", "shifts", "my-requests", "my-payslips", "profile"]);

/** Pages about one's own records: they need a linked employee, not a module right. */
export const MY_PAGES = new Set(["my-requests", "my-attendance", "my-payslips"]);

/** A plain Employee login (a custom role stored as EMPLOYEE gets its own permissions instead). */
export const isEmployeePortal = (user: AuthUser | null) => user?.role === Role.EMPLOYEE && !user?.customRoleId;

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

  const employeePortal = isEmployeePortal(user);

  const isTabPermitted = useMemo(() => {
    // "My" pages show one's own records, so even an administrator needs a linked employee record.
    if (MY_PAGES.has(activeTab) && !user?.employeeId) return false;
    if (isMaster) return true;
    // Strict employee portal: only their own pages.
    if (employeePortal) return EMPLOYEE_PORTAL_TABS.has(activeTab);
    if (activeTab === "permissions") return false;
    if (activeTab === "settings") return canOpenSettings;
    if (activeTab === "shifts") return canReadAny(can, SHIFT_PAGE_MODULES);
    if (activeTab === "requests") return canReadAny(can, REQUEST_MODULES);
    // Own requests and own punches need a linked employee record, not a module right.
    if (MY_PAGES.has(activeTab)) return true;
    if (activeTab === "punches") return can("punches", "read") || Boolean(user?.employeeId);
    const module = TAB_MODULE[activeTab];
    return module ? can(module, "read") : true;
  }, [isMaster, employeePortal, can, canOpenSettings, activeTab, user?.employeeId]);

  return {
    role,
    isMaster,
    modules,
    can,
    isTabPermitted,
    canOpenSettings,
    /** Plain Employee login: the strict self-service portal. */
    employeePortal,
    /** Branches where this person may add or change devices and other branch-level data (null = all). */
    writableBranchIds: user?.scope?.writableBranchIds ?? null,
  };
}
