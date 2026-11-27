import React from "react";
import { Users, Shield, ShieldCheck, Building2, LayoutGrid, Plus, Lock, Clock } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Card, Button, EmptyState, PageHeader, Tabs, TabsList, TabsTrigger, TabsCount } from "@biometric/ui";
import { UsersView } from "./UsersView";
import { SettingsOverview } from "./SettingsOverview";
import { DisplaySettings } from "./DisplaySettings";
import { AttendanceLockCard } from "../../attendance/components/AttendanceLockCard";
import { ApprovalStepsCard } from "../../requests/components/ApprovalStepsCard";
import { PasswordPolicyCard } from "./PasswordPolicyCard";
import { organizationApi } from "../../organization/services/organization.service";
import { RolePermissionsView } from "./RolePermissionsView";
import { useCustomRoles } from "../hooks/useCustomRoles";
import { AuditLogsView } from "./AuditLogsView";
import type { UserAccountItem } from "../services/users.service";
import { Role } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";

export type SettingsSubTab =
  | "overview"
  | "users"
  | "permissions"
  | "audit"
  | "display";

interface SettingsHubViewProps {
  userRole?: Role | string;
  can: CanFn;
  activeSubTab: SettingsSubTab;
  onSubTabChange: (tab: SettingsSubTab) => void;
  /** Open another page of the app (e.g. Rules & Holidays, which has its own page). */
  onOpenPage: (tab: string) => void;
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
  onOpenPage,
}) => {
  const isMaster = userRole === Role.COMPANY_ADMIN;
  const canSeeUsers = can("users", "read");
  const canSeeAudit = can("audit_logs", "read");
  const canSeeRules = can("policy_rules", "read");
  // Workspace is the branch list, so it follows the branches read right.
  const canSeeWorkspace = can("branches", "read");

  const customRoles = useCustomRoles(isMaster);
  const branches = useQuery({
    queryKey: ["organization", "branches"],
    queryFn: organizationApi.getBranches,
    enabled: canSeeWorkspace,
  });
  const sections = React.useMemo(() => {
    const list: Array<{
      id: SettingsSubTab;
      label: string;
      shortLabel: string;
      icon: any;
      badge?: string;
      color: string;
      desc: string;
    }> = [
      {
        id: "overview" as SettingsSubTab,
        label: "Settings",
        shortLabel: "Overview",
        icon: LayoutGrid,
        color: "text-blue-600 bg-blue-50 border-blue-100",
        desc: "Accounts, roles, attendance rules and company details in one place.",
      },
    ];

    if (canSeeUsers) {
      list.push({
        id: "users" as SettingsSubTab,
        label: "Accounts",
        shortLabel: "Accounts",
        icon: Users,
        badge: `${users.length}`,
        color: "text-emerald-600 bg-emerald-50 border-emerald-100",
        desc: "Create logins, give roles and choose whose data each person can see.",
      });
    }

    if (isMaster) {
      list.push({
        id: "permissions" as SettingsSubTab,
        label: "Roles and permissions",
        shortLabel: "Roles",
        icon: Shield,
        // Five built-in roles plus the company's own.
        badge: `${5 + (customRoles.data?.length ?? 0)}`,
        color: "text-purple-600 bg-purple-50 border-purple-100",
        desc: "Decide what each role can do. Add your own roles.",
      });
    }

    if (canSeeAudit) {
      list.push({
        id: "audit" as SettingsSubTab,
        label: "Activity log",
        shortLabel: "Activity log",
        icon: ShieldCheck,
        color: "text-indigo-600 bg-indigo-50 border-indigo-100",
        desc: "Who signed in, changed a role or approved a request, and when.",
      });
    }

    list.push({
      id: "display" as SettingsSubTab,
      label: "Display",
      shortLabel: "Display",
      icon: Clock,
      color: "text-sky-600 bg-sky-50 border-sky-100",
      desc: "How times are shown to you: 12-hour or 24-hour.",
    });

    return list;
  }, [isMaster, canSeeUsers, canSeeAudit, canSeeWorkspace, users.length, customRoles.data?.length]);

  // If currently active section is not available for this role, fallback to overview
  const activeSection = sections.find((s) => s.id === activeSubTab) || sections[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={activeSection.label}
        description={activeSection.desc}
        icon={activeSection.icon}
        actions={
          <>
            {activeSubTab !== "overview" && (
              <Button variant="outline" size="sm" onClick={() => onSubTabChange("overview")} className="gap-1.5 text-xs">
                <LayoutGrid className="h-3.5 w-3.5" />
                All settings
              </Button>
            )}
            {activeSubTab === "users" && can("users", "create") && (
              <Button variant="primary" size="sm" onClick={onOpenCreateUser} className="gap-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" />
                Add account
              </Button>
            )}
          </>
        }
      />

      {/* Only the tab strip stays pinned while the page scrolls */}
      <div className="sticky -top-2 z-20 -mx-6 bg-panel/90 px-6 py-2 backdrop-blur lg:-top-2 lg:-mx-8 lg:px-8">
        <Tabs value={activeSubTab} onValueChange={(v) => onSubTabChange(v as SettingsSubTab)}>
          <TabsList aria-label="Settings sections" className="h-auto max-w-full justify-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {sections.map((sec) => {
              const SecIcon = sec.icon;
              return (
                <TabsTrigger key={sec.id} value={sec.id} className="gap-2 px-4 text-[13px]">
                  <SecIcon className="h-4 w-4" aria-hidden="true" />
                  <span>{sec.shortLabel ?? sec.label}</span>
                  {sec.badge && <TabsCount>{sec.badge}</TabsCount>}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      </div>

      {activeSubTab === "overview" && (
        <SettingsOverview
          canSeeUsers={canSeeUsers}
          canSeeRoles={isMaster}
          canSeeAudit={canSeeAudit}
          canSeeRules={canSeeRules}
          canSeeWorkspace={canSeeWorkspace}
          accounts={{ total: users.length, active: users.filter((u) => u.isActive).length }}
          roleCount={5}
          customRoleCount={customRoles.data?.length ?? 0}
          branchCount={branches.data ? branches.data.length : null}
          onOpenTab={onSubTabChange}
          onOpenPage={onOpenPage}
        />
      )}

      {activeSubTab === "overview" && isMaster && (
        <>
          <AttendanceLockCard />
          <ApprovalStepsCard />
          <PasswordPolicyCard />
        </>
      )}

      {activeSubTab === "display" && <DisplaySettings />}

      {/* 5. SUB-VIEW: USER ACCOUNTS */}
      {activeSubTab === "users" && canSeeUsers && (
        <UsersView
          users={users}
          onToggleStatus={onToggleUserStatus}
          canChangeRole={userRole === Role.COMPANY_ADMIN}
          canUpdate={can("users", "update")}
        />
      )}

      {/* 6. SUB-VIEW: ROLE PERMISSIONS RBAC */}
      {activeSubTab === "permissions" && (
        isMaster ? (
          <RolePermissionsView />
        ) : (
          <Card className="border border-slate-200 bg-white">
            <EmptyState
              icon={Lock}
              title="Only the Company Admin can change roles"
              description="Ask your Company Admin if a role needs different rights."
            />
          </Card>
        )
      )}

      {/* 7. SUB-VIEW: SECURITY AUDIT LOGS */}
      {activeSubTab === "audit" && (
        canSeeAudit ? (
          <AuditLogsView />
        ) : (
          <Card className="border border-slate-200 bg-white">
            <EmptyState
              icon={Lock}
              title="You don't have access to the activity log"
              description="Your role does not include it. A Company Admin can add it under Roles and permissions."
            />
          </Card>
        )
      )}

      {/* 8. SUB-VIEW: POLICY RULES */}
    </div>
  );
};
