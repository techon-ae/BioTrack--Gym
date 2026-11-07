import React, { useState, useMemo } from "react";
import {
  LayoutDashboard,
  Zap,
  Building2,
  Users2,
  Tag,
  UserCheck,
  FolderKanban,
  Binary,
  Cpu,
  MessageSquare,
  Clock,
  CalendarCheck,
  Coffee,
  FileText,
  Timer,
  ShieldCheck,
  Settings,
  Users,
  Shield,
  Sliders,
  Search,
  Fingerprint,
  X,
} from "lucide-react";
import {
  Role,
  DEFAULT_ROLE_PERMISSIONS,
  type AuthUser,
  type RolePermissionsConfig,
} from "@biometric/shared";

export interface NavSection {
  category: string;
  items: {
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    count?: string;
    isLive?: boolean;
    isPending?: boolean;
  }[];
}

interface DashboardSidebarProps {
  user: AuthUser | null;
  isSidebarCollapsed: boolean;
  onToggleSidebar?: () => void;
  selectedBranch: string;
  branchesCount: number;
  activeTab: string;
  onTabChange: (tab: string) => void;
  departmentsCount: number;
  designationsCount: number;
  employeesCount: number;
  groupsCount: number;
  usersCount?: number;
  devicesCount?: number;
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  user,
  isSidebarCollapsed,
  branchesCount,
  activeTab,
  onTabChange,
  departmentsCount,
  designationsCount,
  employeesCount,
  groupsCount,
  usersCount,
  devicesCount = 0,
}) => {
  const [navSearch, setNavSearch] = useState<string>("");

  const role = (user?.role as Role) || Role.EMPLOYEE;
  const isMaster = role === Role.COMPANY_ADMIN;
  const perms: RolePermissionsConfig =
    (user as any)?.permissions ||
    ({
      role,
      ...(DEFAULT_ROLE_PERMISSIONS[role] || DEFAULT_ROLE_PERMISSIONS[Role.EMPLOYEE]),
    } as RolePermissionsConfig);

  const canAccessSettings =
    role === Role.COMPANY_ADMIN ||
    role === Role.HR_ADMIN ||
    role === Role.BRANCH_ADMIN;

  const isSettingsActive =
    activeTab === "settings" ||
    activeTab === "users" ||
    activeTab === "permissions" ||
    activeTab === "audit" ||
    activeTab === "rules" ||
    activeTab === "profile";

  // Dynamic Navigation Sections strictly scoped to User Role & Active Feature Toggles
  const allNavSections = useMemo((): NavSection[] => {
    const sections: NavSection[] = [];

    // 1. OVERVIEW (Available to all, customized for employee self-service)
    sections.push({
      category: "Overview",
      items: [
        {
          id: "dashboard",
          label: role === Role.EMPLOYEE ? "My Dashboard" : "Dashboard",
          icon: LayoutDashboard,
        },
        {
          id: "punches",
          label:
            role === Role.EMPLOYEE
              ? "My Punches"
              : role === Role.MANAGER
              ? "Team Punches"
              : "Live Punches",
          icon: Zap,
        },
      ],
    });

    // 2. ORGANIZATION (AREA A) - Controlled by canManageStructure
    if (perms.canManageStructure || isMaster) {
      sections.push({
        category: "Organization",
        items: [
          {
            id: "branches",
            label: "Branches",
            icon: Building2,
            count: `${branchesCount}`,
          },
          {
            id: "departments",
            label: "Departments",
            icon: Users2,
            count: `${departmentsCount}`,
          },
          {
            id: "designations",
            label: "Designations",
            icon: Tag,
            count: `${designationsCount}`,
          },
        ],
      });
    }

    // 3. WORKFORCE (AREA C) - Controlled by canManageWorkforce & Role
    if (role === Role.MANAGER) {
      sections.push({
        category: "My Department",
        items: [
          {
            id: "employees",
            label: "Department Staff",
            icon: UserCheck,
            count: `${employeesCount}`,
          },
        ],
      });
    } else if ((perms.canManageWorkforce || isMaster) && role !== Role.EMPLOYEE) {
      sections.push({
        category: "Workforce",
        items: [
          {
            id: "employees",
            label: "Employee Directory",
            icon: UserCheck,
            count: `${employeesCount}`,
          },
          {
            id: "groups",
            label: "Employee Groups",
            icon: FolderKanban,
            count: `${groupsCount}`,
          },
          { id: "pins", label: "Biometric PINs", icon: Binary },
        ],
      });
    }

    // 4. DEVICES & HARDWARE (AREA D) - Controlled by canManageDevices
    if (perms.canManageDevices || isMaster) {
      sections.push({
        category: "Devices",
        items: [
          {
            id: "devices",
            label: "Devices",
            icon: Cpu,
            count: `${devicesCount}`,
          },
          { id: "messages", label: "Broadcasts", icon: MessageSquare },
        ],
      });
    }

    // 5. TIME & ATTENDANCE (AREA E) - Customized by permissions
    if (role === Role.EMPLOYEE) {
      sections.push({
        category: "Attendance",
        items: [
          { id: "daily", label: "My Attendance", icon: CalendarCheck },
          { id: "shifts", label: "My Shifts", icon: Clock },
          { id: "breaks", label: "Break Policy", icon: Coffee },
        ],
      });
    } else if (perms.canManageShifts || isMaster) {
      sections.push({
        category: "Attendance",
        items: [
          { id: "shifts", label: "Shifts", icon: Clock },
          { id: "daily", label: "Daily Attendance", icon: CalendarCheck },
        ],
      });
    } else if (perms.canExportReports) {
      sections.push({
        category: "Attendance",
        items: [
          { id: "daily", label: "Attendance Records", icon: CalendarCheck },
        ],
      });
    }

    // 6. LEAVES & APPROVALS (AREA F)
    if (role === Role.EMPLOYEE) {
      sections.push({
        category: "My Requests",
        items: [
          { id: "leaves", label: "My Leave Requests", icon: FileText },
          { id: "overtime", label: "My Overtime Claims", icon: Timer },
        ],
      });
    } else if (perms.canApproveRequests || isMaster) {
      sections.push({
        category: "Approvals",
        items: [
          {
            id: "leaves",
            label: "Leave Approvals",
            icon: FileText,
          },
          { id: "overtime", label: "Overtime Approvals", icon: Timer },
        ],
      });
    }

    // 7. SETTINGS & SECURITY (AREA B & G) - Strictly filtered
    if (canAccessSettings) {
      const settingsItems: NavSection["items"] = [
        {
          id: "settings",
          label: "Settings",
          icon: Settings,
        },
      ];

      // Users management: Company Admin and HR Admin
      if (isMaster || role === Role.HR_ADMIN) {
        settingsItems.push({
          id: "users",
          label: "Users & Accounts",
          icon: Users,
          count: usersCount ? `${usersCount}` : undefined,
        });
      }

      // Role Permissions (RBAC): ONLY Company Admin
      if (isMaster) {
        settingsItems.push({
          id: "permissions",
          label: "Role Permissions",
          icon: Shield,
        });
        settingsItems.push({
          id: "audit",
          label: "Security Audit Logs",
          icon: ShieldCheck,
        });
      }

      // Policy rules
      settingsItems.push({
        id: "rules",
        label: isMaster ? "Policy Rules" : "Attendance Policies",
        icon: Sliders,
      });

      sections.push({
        category: "Settings",
        items: settingsItems,
      });
    }

    return sections;
  }, [
    role,
    perms,
    isMaster,
    canAccessSettings,
    branchesCount,
    departmentsCount,
    designationsCount,
    employeesCount,
    groupsCount,
    usersCount,
    devicesCount,
  ]);

  // Quick filter inside sidebar navigation
  const filteredNavSections = useMemo(() => {
    if (!navSearch.trim()) return allNavSections;
    const q = navSearch.toLowerCase();
    return allNavSections
      .map((sec) => ({
        ...sec,
        items: sec.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            sec.category.toLowerCase().includes(q)
        ),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [allNavSections, navSearch]);

  const initials = (user?.username || "AD").slice(0, 2).toUpperCase();
  const roleDisplay = {
    COMPANY_ADMIN: {
      label: "Company Admin",
      color: "text-purple-700 bg-purple-50 border-purple-200/60",
    },
    BRANCH_ADMIN: {
      label: "Branch Admin",
      color: "text-emerald-700 bg-emerald-50 border-emerald-200/60",
    },
    HR_ADMIN: {
      label: "HR Admin",
      color: "text-blue-700 bg-blue-50 border-blue-200/60",
    },
    MANAGER: {
      label: "Dept Manager",
      color: "text-amber-700 bg-amber-50 border-amber-200/60",
    },
    EMPLOYEE: {
      label: "Staff Employee",
      color: "text-slate-700 bg-slate-100 border-slate-200/60",
    },
  }[role] || {
    label: role,
    color: "text-slate-700 bg-slate-100 border-slate-200/60",
  };

  return (
    <aside
      className={`${
        isSidebarCollapsed ? "w-[68px]" : "w-60"
      } bg-white border-r border-slate-200 flex flex-col shrink-0 transition-[width] duration-200 ease-in-out select-none`}
    >
      {/* Brand */}
      <div
        className={`h-14 flex items-center border-b border-slate-100 shrink-0 ${
          isSidebarCollapsed ? "justify-center" : "px-4 gap-2.5"
        }`}
      >
        <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
          <Fingerprint className="w-4.5 h-4.5" />
        </div>
        {!isSidebarCollapsed && (
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 text-sm truncate leading-tight">
              Biometric
            </p>
            <p className="text-[11px] text-slate-400 truncate leading-tight">
              Attendance platform
            </p>
          </div>
        )}
      </div>

      {/* Quick filter */}
      {!isSidebarCollapsed && (
        <div className="px-3 pt-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Find a page"
              className="w-full pl-8 pr-7 py-1.5 text-[13px] bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
            />
            {navSearch && (
              <button
                type="button"
                onClick={() => setNavSearch("")}
                aria-label="Clear"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {filteredNavSections.map((sec) => (
          <div key={sec.category} className="space-y-0.5">
            {!isSidebarCollapsed ? (
              <p className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                {sec.category}
              </p>
            ) : (
              <div className="my-1 border-t border-slate-100" />
            )}

            {sec.items.map((item) => {
              const isActive = activeTab === item.id;
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  title={item.label}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative w-full flex items-center gap-3 py-2 rounded-lg text-[13px] font-medium transition-colors group focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                    isSidebarCollapsed ? "justify-center px-0" : "px-2.5"
                  } ${
                    isActive
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                  }`}
                >
                  {isActive && !isSidebarCollapsed && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-blue-600" />
                  )}
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      isActive ? "text-blue-600" : "text-slate-400 group-hover:text-slate-600"
                    }`}
                  />
                  {!isSidebarCollapsed && (
                    <span className="truncate flex-1 text-left">{item.label}</span>
                  )}
                  {!isSidebarCollapsed && item.count && (
                    <span
                      className={`text-[11px] px-1.5 rounded-md font-medium tabular-nums ${
                        isActive ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}

        {filteredNavSections.length === 0 && (
          <div className="p-4 text-center text-xs text-slate-400">No matching pages</div>
        )}
      </nav>

      {/* Account */}
      <div className="p-3 border-t border-slate-100 shrink-0">
        {!isSidebarCollapsed ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-slate-800 text-white font-semibold flex items-center justify-center text-xs shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <span className="font-medium text-slate-900 text-[13px] block truncate leading-tight">
                {user?.username || "admin"}
              </span>
              <span className="text-[11px] text-slate-400 block truncate leading-tight">
                {roleDisplay.label}
              </span>
            </div>
            {canAccessSettings && (
              <button
                type="button"
                onClick={() => onTabChange("settings")}
                title="Settings"
                aria-label="Settings"
                className={`p-1.5 rounded-lg transition-colors ${
                  isSettingsActive
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
          </div>
        ) : (
          <div className="flex justify-center">
            <div
              className="w-8 h-8 rounded-full bg-slate-800 text-white font-semibold flex items-center justify-center text-xs"
              title={`${user?.username} (${roleDisplay.label})`}
            >
              {initials}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
