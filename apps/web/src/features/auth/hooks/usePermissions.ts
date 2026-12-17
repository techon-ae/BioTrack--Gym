import { useMemo } from "react";
import { Role, isPortalRole, type AuthUser, type ModuleKey } from "@biometric/shared";
import { createCan, resolveUserModules, type CanFn } from "../lib/permissions";

/** Which module a sidebar tab belongs to. Every tab has exactly one module. */
const TAB_MODULE: Record<string, ModuleKey> = {
  branches: "branches",
  departments: "departments",
  designations: "designations",
  members: "members",
  groups: "member_groups",
  devices: "devices",
  punches: "punches",
  "live-monitor": "punches",
  users: "users",
  audit: "audit_logs",
  reports: "reports",
  memberships: "memberships",
  "front-desk": "memberships",
  "day-passes": "pos",
  payments: "payments",
  plans: "subscription_plans",
  "plan-groups": "subscription_plans",
  trainers: "trainers",
  "payment-methods": "payment_methods",
  discounts: "discounts",
  doors: "doors",
  areas: "areas",
  timezones: "timezones",
  products: "products",
  "product-groups": "products",
  suppliers: "suppliers",
  "stock-invoices": "stock_invoices",
  pos: "pos",
  invoices: "invoices",
};

export const canReadAny = (can: CanFn, modules: readonly ModuleKey[]) => modules.some((m) => can(m, "read"));

/**
 * The member portal: the only pages a plain Member login can open, whatever module
 * rights say. Everything is about their own records.
 */
export const EMPLOYEE_PORTAL_TABS = new Set(["dashboard", "punches", "profile"]);

/** A plain Member login (a custom role stored as EMPLOYEE gets its own permissions instead). */
export const isMemberPortal = (user: AuthUser | null) => isPortalRole(user?.role) && !user?.customRoleId;

/**
 * Single place for "what may this user see/do" in the portal. Every check is one
 * module and one action (create / read / update / delete), never a shared flag.
 */
export function usePermissions(user: AuthUser | null, activeTab: string) {
  const role = (user?.role as Role) || Role.EMPLOYEE;
  const isMaster = role === Role.COMPANY_ADMIN;

  const modules = useMemo(() => resolveUserModules(user), [user]);
  const can = useMemo(() => createCan(user), [user]);

  const canOpenSettings = isMaster || can("users", "read") || can("audit_logs", "read");

  const memberPortal = isMemberPortal(user);

  const isTabPermitted = useMemo(() => {
    if (isMaster) return true;
    // Strict member portal: only their own pages.
    if (memberPortal) return EMPLOYEE_PORTAL_TABS.has(activeTab);
    // Company Admin only (the hub also checks it).
    if (activeTab === "permissions" || activeTab === "system-settings" || activeTab === "whatsapp") return false;
    if (activeTab === "settings") return canOpenSettings;
    // Own punches need a linked member record, not a module right.
    if (activeTab === "punches") return can("punches", "read") || Boolean(user?.memberId);
    const module = TAB_MODULE[activeTab];
    return module ? can(module, "read") : true;
  }, [isMaster, memberPortal, can, canOpenSettings, activeTab, user?.memberId]);

  return {
    role,
    isMaster,
    modules,
    can,
    isTabPermitted,
    canOpenSettings,
    /** Plain Member login: the strict self-service portal. */
    memberPortal,
    /** Branches where this person may add or change devices and other branch-level data (null = all). */
    writableBranchIds: user?.scope?.writableBranchIds ?? null,
  };
}
