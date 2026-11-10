import React from "react";
import {
  Users,
  Shield,
  ShieldCheck,
  Sliders,
  Bell,
  Building2,
  LayoutGrid,
  ArrowRight,
  Plus,
  Server,
  Database,
  Lock,
  Activity,
  Sparkles,
} from "lucide-react";
import {
  Card,
  Button,
  Badge,
} from "@biometric/ui";
import { UsersView } from "./UsersView";
import { RolePermissionsView } from "./RolePermissionsView";
import { AuditLogsView } from "./AuditLogsView";
import { PolicyRulesView } from "./PolicyRulesView";
import { AlertsView } from "../../alerts/components/AlertsView";
import type { UserAccountItem } from "../services/users.service";
import { Role } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";

export type SettingsSubTab =
  | "overview"
  | "users"
  | "permissions"
  | "rules"
  | "alerts"
  | "audit"
  | "profile";

interface SettingsHubViewProps {
  userRole?: Role | string;
  can: CanFn;
  activeSubTab: SettingsSubTab;
  onSubTabChange: (tab: SettingsSubTab) => void;
  users: UserAccountItem[];
  onOpenCreateUser: () => void;
  onToggleUserStatus: (userId: string, currentStatus: boolean) => void;
}

export const SettingsHubView: React.FC<SettingsHubViewProps> = ({
  userRole,
  can,
  activeSubTab,
  onSubTabChange,
  users,
  onOpenCreateUser,
  onToggleUserStatus,
}) => {
  const isMaster = userRole === Role.COMPANY_ADMIN;
  const canSeeUsers = can("users", "read");
  const canSeeAudit = can("audit_logs", "read");
  const canSeeRules = can("policy_rules", "read");

  const sections = React.useMemo(() => {
    const list: Array<{
      id: SettingsSubTab;
      label: string;
      shortLabel: string;
      icon: any;
      badge?: string;
      color: string;
      desc: string;
      tag?: string;
    }> = [
      {
        id: "overview" as SettingsSubTab,
        label: "Directory & Overview",
        shortLabel: "Overview",
        icon: LayoutGrid,
        color: "text-blue-600 bg-blue-50 border-blue-100",
        desc: "Administrative settings index and system architecture",
      },
    ];

    if (canSeeUsers) {
      list.push({
        id: "users" as SettingsSubTab,
        label: "Portal User Accounts",
        shortLabel: "Users",
        icon: Users,
        badge: `${users.length}`,
        color: "text-emerald-600 bg-emerald-50 border-emerald-100",
        desc: "Provision logins, assign roles & multi-branch scoping",
        tag: "Area B",
      });
    }

    if (isMaster) {
      list.push({
        id: "permissions" as SettingsSubTab,
        label: "Role Permissions (RBAC)",
        shortLabel: "Permissions",
        icon: Shield,
        badge: "5",
        color: "text-purple-600 bg-purple-50 border-purple-100",
        desc: "Create, read, update and delete per module",
        tag: "Industry Standard",
      });
    }

    if (canSeeRules) {
      list.push({
        id: "rules" as SettingsSubTab,
        label: "Attendance Policy Rules",
        shortLabel: "Policies",
        icon: Sliders,
        color: "text-amber-600 bg-amber-50 border-amber-100",
        desc: "Grace periods, late rules, deductions & overtime modes",
        tag: "Area G",
      });
    }

    if (canSeeRules) {
      list.push({
        id: "alerts" as SettingsSubTab,
        label: "Alerts",
        shortLabel: "Alerts",
        icon: Bell,
        color: "text-rose-600 bg-rose-50 border-rose-100",
        desc: "Email the head of department and HR when late, early leave or absences pass a limit",
        tag: "Area E",
      });
    }

    if (canSeeAudit) {
      list.push({
        id: "audit" as SettingsSubTab,
        label: "Security & Audit Logs",
        shortLabel: "Audit Logs",
        icon: ShieldCheck,
        color: "text-indigo-600 bg-indigo-50 border-indigo-100",
        desc: "System event history, login attempts & JSON inspector",
        tag: "Compliance",
      });
    }

    list.push({
      id: "profile" as SettingsSubTab,
      label: "Workspace Profile",
      shortLabel: "Profile",
      icon: Building2,
      color: "text-slate-600 bg-slate-100 border-slate-200",
      desc: "Tenant identity, headquarters & multi-branch license",
      tag: "System",
    });

    return list;
  }, [isMaster, canSeeUsers, canSeeAudit, canSeeRules, users.length]);

  // If currently active section is not available for this role, fallback to overview
  const activeSection = sections.find((s) => s.id === activeSubTab) || sections[0];
  const ActiveIcon = activeSection.icon;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border shadow-2xs ${activeSection.color}`}
            aria-hidden="true"
          >
            <ActiveIcon className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{activeSection.label}</h1>
            <p className="mt-1 max-w-prose text-sm leading-relaxed text-slate-500">{activeSection.desc}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {activeSubTab !== "overview" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onSubTabChange("overview")}
              className="gap-1.5 border-slate-300 bg-white text-xs text-slate-600"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              All settings
            </Button>
          )}
          {activeSubTab === "users" && can("users", "create") && (
            <Button variant="primary" size="sm" onClick={onOpenCreateUser} className="gap-1.5 text-xs shadow-xs">
              <Plus className="h-3.5 w-3.5" />
              Create user account
            </Button>
          )}
        </div>
      </div>

      {/* Only the tab strip stays pinned while the page scrolls */}
      <div className="sticky -top-6 z-20 -mx-6 h-12 border-b border-slate-200 bg-white px-6 lg:-top-8 lg:-mx-8 lg:px-8">
        <div
          role="tablist"
          aria-label="Settings sections"
          className="flex h-full items-stretch gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {sections.map((sec) => {
            const isCurrent = activeSubTab === sec.id;
            const SecIcon = sec.icon;
            return (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                onClick={() => onSubTabChange(sec.id)}
                className={`flex shrink-0 items-center gap-2 border-b-2 px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                  isCurrent
                    ? "border-blue-600 text-blue-700"
                    : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900"
                }`}
              >
                <SecIcon className="h-4 w-4" aria-hidden="true" />
                <span>{sec.shortLabel ?? sec.label}</span>
                {sec.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
                      isCurrent ? "bg-blue-100 text-blue-700" : "bg-slate-200/70 text-slate-600"
                    }`}
                  >
                    {sec.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. SUB-VIEW: OVERVIEW DIRECTORY (When user clicks Settings or Overview) */}
      {activeSubTab === "overview" && (
        <div className="space-y-6">
          {/* Section Directory Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* Card 1: User Accounts */}
            {canSeeUsers && (
              <Card className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between group">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center">
                      <Users className="w-5 h-5 text-emerald-600" />
                    </div>
                    <Badge variant="success" className="text-xs font-semibold">
                      {users.length} Active Logins
                    </Badge>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base group-hover:text-blue-600 transition-colors">
                      User Accounts & Scoping
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Provision portal logins with password hashing. Enforce multi-branch partitioning so Branch Admins are locked to their own facility.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="text-[10px] font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                      Area B Module
                    </span>
                    <span className="text-[10px] font-medium bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded border border-emerald-100">
                      Branch Scoping
                    </span>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-400 font-medium">Manage credentials</span>
                  <button
                    type="button"
                    onClick={() => onSubTabChange("users")}
                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                  >
                    Configure Users
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Card>
            )}

            {/* Card 2: Role Permissions RBAC (Company Admin Exclusive) */}
            {isMaster && (
              <Card className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between group">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center">
                      <Shield className="w-5 h-5 text-purple-600" />
                    </div>
                    <Badge variant="info" className="text-xs font-semibold">
                      5 Roles • 20 Modules
                    </Badge>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base group-hover:text-blue-600 transition-colors">
                      Role Permissions (RBAC)
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Choose create, read, update and delete for every module, separately for each role. Includes a side-by-side comparison and presets.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="text-[10px] font-medium bg-purple-50 text-purple-700 px-2 py-0.5 rounded border border-purple-100">
                      Per-module dropdowns
                    </span>
                    <span className="text-[10px] font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                      Role comparison
                    </span>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-400 font-medium">Per-module access</span>
                  <button
                    type="button"
                    onClick={() => onSubTabChange("permissions")}
                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                  >
                    Configure access
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Card>
            )}

            {/* Card 3: Attendance Policies */}
            {canSeeRules && (
            <Card className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between group">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center">
                    <Sliders className="w-5 h-5 text-amber-600" />
                  </div>
                  <Badge variant="warning" className="text-xs font-semibold">
                    Area G Engine
                  </Badge>
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base group-hover:text-blue-600 transition-colors">
                    Attendance Policy Rule Sets
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Company-wide attendance calculation: 15m grace window, half-day/full-day late thresholds, overtime modes, and missing checkout handling.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-[10px] font-medium bg-amber-50 text-amber-700 px-2 py-0.5 rounded border border-amber-100">
                    Late Deductions
                  </span>
                  <span className="text-[10px] font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                    Overtime Approval
                  </span>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-400 font-medium">Global rule ruleset</span>
                <button
                  type="button"
                  onClick={() => onSubTabChange("rules")}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                >
                  Configure Rules
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </Card>
            )}

            {/* Card 4: Security Audit Logs (Company Admin Exclusive) */}
            {canSeeAudit && (
              <Card className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between group">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5 text-indigo-600" />
                    </div>
                    <Badge variant="neutral" className="text-xs font-semibold">
                      Immutable Trail
                    </Badge>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base group-hover:text-blue-600 transition-colors">
                      Security & System Audit Logs
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Comprehensive compliance log of logins, administrative user modifications, role alterations, socket events, and IP addresses with JSON inspection.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="text-[10px] font-medium bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-100">
                      JSON Inspector
                    </span>
                    <span className="text-[10px] font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                      CSV Export
                    </span>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-400 font-medium">Event auditing</span>
                  <button
                    type="button"
                    onClick={() => onSubTabChange("audit")}
                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                  >
                    Inspect Audit Trail
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Card>
            )}

            {/* Card 5: Workspace & Tenant Profile */}
            <Card className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between group">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center">
                    <Building2 className="w-5 h-5 text-blue-600" />
                  </div>
                  <Badge variant="info" className="text-xs font-semibold">
                    Multi-Branch Enterprise
                  </Badge>
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base group-hover:text-blue-600 transition-colors">
                    Workspace & Tenant Profile
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Review your organization credentials, active branch locations, timezones, enterprise subscription tier, and terminal network socket configuration.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-[10px] font-medium bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-100">
                    Abu Dhabi Hub & Bangalore
                  </span>
                  <span className="text-[10px] font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                    Port 4370 TCP/IP
                  </span>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-400 font-medium">Tenant metadata</span>
                <button
                  type="button"
                  onClick={() => onSubTabChange("profile")}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                >
                  View Profile
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </Card>
          </div>

          {/* System Health & Architecture Summary Bar */}
          <Card className="p-5 bg-gradient-to-r from-slate-50 via-white to-blue-50/40 border border-slate-200/90 rounded-2xl shadow-xs">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200/60">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                <span className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                  Live System Architecture & Tenant Health
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Operational & Synced
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <Database className="w-3.5 h-3.5 text-blue-600" />
                  <span className="text-[11px] font-medium">Database Layer</span>
                </div>
                <span className="font-bold text-slate-900 block text-xs">PostgreSQL 16 RLS</span>
                <span className="text-[10px] text-slate-500">Row-Level Tenant Isolation</span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <Server className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-[11px] font-medium">Terminal Daemon</span>
                </div>
                <span className="font-bold text-slate-900 block text-xs">Port 4370 TCP/IP</span>
                <span className="text-[10px] text-slate-500">ZK Biometric Real-time Socket</span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <Lock className="w-3.5 h-3.5 text-purple-600" />
                  <span className="text-[11px] font-medium">Security Standard</span>
                </div>
                <span className="font-bold text-slate-900 block text-xs">RBAC + Branch Scope</span>
                <span className="text-[10px] text-slate-500">Permanent Admin Lockout Guard</span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-2xs">
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <Building2 className="w-3.5 h-3.5 text-amber-600" />
                  <span className="text-[11px] font-medium">Active Branches</span>
                </div>
                <span className="font-bold text-slate-900 block text-xs">2 Dedicated Facilities</span>
                <span className="text-[10px] text-slate-500">Abu Dhabi Hub & Bangalore HQ</span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 4. SUB-VIEW: WORKSPACE PROFILE */}
      {activeSubTab === "profile" && (
        <div className="space-y-6">
          <Card className="p-6 bg-white border border-slate-200/90 rounded-2xl shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center font-bold text-lg">
                  MBG
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Mphasis Biometric Global Workspace
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tenant ID: <code className="font-mono text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">mphasis-demo</code> • Plan: Enterprise Multi-Branch Live
                  </p>
                </div>
              </div>
              <Badge variant="success" className="text-xs font-semibold self-start sm:self-auto">
                Live Active Tenant
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200 space-y-1">
                <span className="text-slate-400 font-medium block text-[10px] uppercase">Primary Headquarters</span>
                <span className="font-bold text-slate-900 block text-sm">Abu Dhabi Hub</span>
                <span className="text-[11px] text-slate-500">United Arab Emirates • UTC+4</span>
              </div>

              <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200 space-y-1">
                <span className="text-slate-400 font-medium block text-[10px] uppercase">Secondary Facility</span>
                <span className="font-bold text-slate-900 block text-sm">Bangalore Tech Center</span>
                <span className="text-[11px] text-slate-500">Karnataka, India • UTC+5:30</span>
              </div>

              <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200 space-y-1">
                <span className="text-slate-400 font-medium block text-[10px] uppercase">Biometric Hardware Protocol</span>
                <span className="font-bold text-slate-900 block text-sm">Port 4370 TCP/IP</span>
                <span className="text-[11px] text-slate-500">Real-time attendance push & device sync</span>
              </div>
            </div>

            <div className="p-4 bg-blue-50/60 rounded-xl border border-blue-100 flex items-start gap-3 text-xs text-blue-900">
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold block mb-0.5">Enterprise Multi-Branch Isolation Architecture</span>
                Every employee record, biometric punch log, shift assignment, and terminal reader is partitioned by <code className="bg-white/80 px-1 py-0.5 rounded font-mono text-[11px]">organization_id</code> and <code className="bg-white/80 px-1 py-0.5 rounded font-mono text-[11px]">branch_id</code>. Branch Administrators cannot inspect or alter data belonging to other branches.
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 5. SUB-VIEW: USER ACCOUNTS */}
      {activeSubTab === "users" && (
        <UsersView
          users={users}
          onToggleStatus={onToggleUserStatus}
        />
      )}

      {/* 6. SUB-VIEW: ROLE PERMISSIONS RBAC */}
      {activeSubTab === "permissions" && (
        isMaster ? (
          <RolePermissionsView />
        ) : (
          <Card className="p-8 text-center text-slate-500 bg-white border border-slate-200">
            <Lock className="w-8 h-8 mx-auto text-amber-500 mb-2" />
            <p className="font-semibold text-slate-800">Access Restricted</p>
            <p className="text-xs mt-1">Role Permissions configuration is restricted to the Master Company Administrator.</p>
          </Card>
        )
      )}

      {/* 7. SUB-VIEW: SECURITY AUDIT LOGS */}
      {activeSubTab === "audit" && (
        canSeeAudit ? (
          <AuditLogsView />
        ) : (
          <Card className="p-8 text-center text-slate-500 bg-white border border-slate-200">
            <Lock className="w-8 h-8 mx-auto text-amber-500 mb-2" />
            <p className="font-semibold text-slate-800">Access Restricted</p>
            <p className="text-xs mt-1">Your role does not have access to audit logs. A Company Admin can change this in Role Permissions.</p>
          </Card>
        )
      )}

      {/* 8. SUB-VIEW: POLICY RULES */}
      {activeSubTab === "rules" && <PolicyRulesView />}

      {/* 9. SUB-VIEW: ALERTS */}
      {activeSubTab === "alerts" && canSeeRules && (
        <AlertsView canEdit={can("policy_rules", "update")} />
      )}
    </div>
  );
};
