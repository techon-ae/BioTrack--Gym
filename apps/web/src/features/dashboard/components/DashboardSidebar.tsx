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
  MapPin,
  Users,
  Shield,
  Sliders,
  Search,
  PanelLeftClose,
  PanelLeft,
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
  onToggleSidebar,
  selectedBranch,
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
      category: "OVERVIEW",
      items: [
        {
          id: "dashboard",
          label: role === Role.EMPLOYEE ? "My Dashboard" : "Dashboard Hub",
          icon: LayoutDashboard,
          badge: role === Role.EMPLOYEE ? "Self-Service" : "Live",
          isLive: true,
        },
        {
          id: "punches",
          label:
            role === Role.EMPLOYEE
              ? "My Punches"
              : role === Role.MANAGER
              ? "Team Punches"
              : "Real-time Punches",
          icon: Zap,
        },
      ],
    });

    // 2. ORGANIZATION (AREA A) - Controlled by canManageStructure
    if (perms.canManageStructure || isMaster) {
      sections.push({
        category: "ORGANIZATION (AREA A)",
        items: [
          {
            id: "branches",
            label: "Branches",
            icon: Building2,
            count: `${branchesCount} Active`,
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
        category: "MY DEPARTMENT (AREA C)",
        items: [
          {
            id: "employees",
            label: "Department Staff",
            icon: UserCheck,
            count: `${employeesCount} Staff`,
          },
        ],
      });
    } else if ((perms.canManageWorkforce || isMaster) && role !== Role.EMPLOYEE) {
      sections.push({
        category: "WORKFORCE (AREA C)",
        items: [
          {
            id: "employees",
            label: "Employee Directory",
            icon: UserCheck,
            count: `${employeesCount} Staff`,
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
        category: "DEVICES & HARDWARE (AREA D)",
        items: [
          {
            id: "devices",
            label: "Devices",
            icon: Cpu,
            count: `${devicesCount}`,
          },
          { id: "messages", label: "Terminal Broadcasts", icon: MessageSquare },
        ],
      });
    }

    // 5. TIME & ATTENDANCE (AREA E) - Customized by permissions
    if (role === Role.EMPLOYEE) {
      sections.push({
        category: "TIME & ATTENDANCE",
        items: [
          { id: "daily", label: "My Attendance History", icon: CalendarCheck },
          { id: "shifts", label: "My Shift Schedule", icon: Clock },
          { id: "breaks", label: "Break Policy", icon: Coffee },
        ],
      });
    } else if (perms.canManageShifts || isMaster) {
      sections.push({
        category: "TIME & ATTENDANCE (AREA E)",
        items: [
          { id: "shifts", label: "Shifts & Timetables", icon: Clock },
          { id: "daily", label: "Daily Attendance", icon: CalendarCheck },
          { id: "breaks", label: "Break Times", icon: Coffee },
        ],
      });
    } else if (perms.canExportReports) {
      sections.push({
        category: "TIME & ATTENDANCE (AREA E)",
        items: [
          { id: "daily", label: "Attendance Records", icon: CalendarCheck },
        ],
      });
    }

    // 6. LEAVES & APPROVALS (AREA F)
    if (role === Role.EMPLOYEE) {
      sections.push({
        category: "MY LEAVES & REQUESTS (AREA F)",
        items: [
          { id: "leaves", label: "My Leave Requests", icon: FileText },
          { id: "overtime", label: "My Overtime Claims", icon: Timer },
        ],
      });
    } else if (perms.canApproveRequests || isMaster) {
      sections.push({
        category: "LEAVES & APPROVALS (AREA F)",
        items: [
          {
            id: "leaves",
            label: "Leave Approvals",
            icon: FileText,
            count: "2 Pending",
            isPending: true,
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
          label: "Settings Hub",
          icon: Settings,
          badge: "Hub",
        },
      ];

      // Users management: Company Admin and HR Admin
      if (isMaster || role === Role.HR_ADMIN) {
        settingsItems.push({
          id: "users",
          label: "Users & Accounts",
          icon: Users,
          count: usersCount ? `${usersCount} Logins` : "Area B",
        });
      }

      // Role Permissions (RBAC): ONLY Company Admin
      if (isMaster) {
        settingsItems.push({
          id: "permissions",
          label: "Role Permissions (RBAC)",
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
        label: isMaster ? "Policy Rule Sets" : "Attendance Policies",
        icon: Sliders,
      });

      sections.push({
        category: "SETTINGS & SECURITY (AREA B & G)",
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
        isSidebarCollapsed ? "w-20" : "w-64"
      } bg-white border-r border-slate-200/90 flex flex-col shrink-0 transition-all duration-200 ease-in-out shadow-xs select-none`}
    >
      {/* 1. Header: Modern Brand & Workspace Card */}
      {!isSidebarCollapsed ? (
        <div className="p-3 mx-2.5 mt-2.5 bg-gradient-to-br from-blue-50/70 via-slate-50/50 to-white border border-blue-200/70 shadow-2xs rounded-2xl space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold shadow-xs">
                <Fingerprint className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-slate-900 text-xs truncate leading-tight">
                  Mphasis Biometric
                </p>
                <span className="text-[10px] text-slate-400 font-medium block truncate">
                  Enterprise Platform
                </span>
              </div>
            </div>

            {onToggleSidebar && (
              <button
                type="button"
                onClick={onToggleSidebar}
                title="Collapse sidebar"
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Active Branch Context Pill */}
          <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-[11px]">
            <div className="flex items-center gap-1.5 text-blue-700 font-medium truncate">
              <MapPin className="w-3 h-3 text-blue-500 shrink-0" />
              <span className="truncate">
                {selectedBranch !== "ALL"
                  ? selectedBranch
                  : `${branchesCount} Active Branches`}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.2 rounded-full shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Live Synced
            </span>
          </div>
        </div>
      ) : (
        <div className="py-3 flex flex-col items-center gap-2 border-b border-slate-100">
          <div
            className="w-10 h-10 rounded-xl bg-blue-600 text-white shadow-2xs flex items-center justify-center font-bold text-xs"
            title="Mphasis Biometric Global"
          >
            <Fingerprint className="w-5 h-5" />
          </div>
          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              title="Expand sidebar"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* 2. Quick Search in Sidebar (Only when expanded) */}
      {!isSidebarCollapsed && (
        <div className="px-3 pt-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Quick jump..."
              className="w-full pl-8 pr-6 py-1.5 text-xs bg-slate-50 border border-slate-200/80 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500/30 focus:border-blue-400 transition-all"
            />
            {navSearch && (
              <button
                type="button"
                onClick={() => setNavSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3. Dynamic Scoped Vertical Navigation List */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-3.5 text-xs">
        {filteredNavSections.map((sec, idx) => (
          <div key={idx} className="space-y-0.5">
            {!isSidebarCollapsed ? (
              <p className="px-2 pt-1.5 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                {sec.category}
              </p>
            ) : (
              <div className="my-1.5 border-t border-slate-100 mx-1" />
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
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl font-medium transition-all group ${
                    isActive
                      ? "bg-blue-600 text-white font-semibold shadow-xs"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isActive
                          ? "text-white"
                          : "text-slate-400 group-hover:text-blue-600"
                      }`}
                    />
                    {!isSidebarCollapsed && (
                      <span className="truncate text-xs">{item.label}</span>
                    )}
                  </div>

                  {!isSidebarCollapsed && item.badge && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-bold flex items-center gap-1 ${
                        isActive
                          ? "bg-blue-500 text-white"
                          : "bg-blue-50 text-blue-700 border border-blue-200/80"
                      }`}
                    >
                      {item.isLive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                      )}
                      {item.badge}
                    </span>
                  )}

                  {!isSidebarCollapsed && item.count && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                        item.isPending
                          ? isActive
                            ? "bg-amber-400 text-amber-950 font-bold"
                            : "bg-amber-50 text-amber-700 border border-amber-200/80 font-bold"
                          : isActive
                          ? "bg-blue-700 text-white"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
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
          <div className="p-4 text-center text-xs text-slate-400">
            No matching modules available
          </div>
        )}
      </nav>

      {/* 4. Pinned User Account & System Status Footer */}
      <div className="p-2.5 border-t border-slate-200/80 bg-slate-50/50 shrink-0">
        {!isSidebarCollapsed ? (
          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-2xs">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <span className="font-bold text-slate-900 text-xs block truncate leading-tight">
                  {user?.username || "admin"}
                </span>
                <span
                  className={`text-[10px] font-semibold px-1 py-0.2 rounded border inline-block leading-none mt-0.5 truncate max-w-full ${roleDisplay.color}`}
                >
                  {roleDisplay.label}
                </span>
              </div>
            </div>

            {canAccessSettings && (
              <button
                type="button"
                onClick={() => onTabChange("settings")}
                title="Settings & Administration"
                className={`p-1.5 rounded-lg border transition-all ${
                  isSettingsActive
                    ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                    : "bg-slate-50 text-slate-500 border-slate-200 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : (
          <div className="flex justify-center">
            {canAccessSettings ? (
              <button
                type="button"
                onClick={() => onTabChange("settings")}
                title="Settings & Administration"
                className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all ${
                  isSettingsActive
                    ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                    : "bg-white text-slate-600 border-slate-200 hover:text-slate-900"
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
            ) : (
              <div
                className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-700"
                title={`${user?.username} (${roleDisplay.label})`}
              >
                {initials}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
