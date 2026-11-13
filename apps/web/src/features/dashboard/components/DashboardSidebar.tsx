import React, { useEffect, useState, useMemo } from "react";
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
  FileText,
  Timer,
  ShieldCheck,
  Settings,
  Users,
  Shield,
  Sliders,
  Bell,
  BarChart3,
  Search,
  Fingerprint,
  X,
} from "lucide-react";
import { Role, type AuthUser } from "@biometric/shared";
import { createCan } from "../../auth/lib/permissions";
import {
  canReadAny,
  isEmployeePortal,
  REQUEST_MODULES,
  SHIFT_PAGE_MODULES,
} from "../../auth/hooks/usePermissions";
import { useUiStore } from "../../../stores/useUiStore";
import { punchesLabel } from "../page-copy";
import { BranchedMenu, type BranchedMenuItem } from "@biometric/ui";
import { useIsNarrowScreen } from "../../../lib/useIsNarrowScreen";
import { SidebarNavGroup } from "./SidebarNavGroup";

const SETTINGS_CATEGORY = "Settings";

export interface NavSection {
  category: string;
  icon: React.ComponentType<{ className?: string }>;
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
  /** Pending requests the user can handle (badge on "Requests & Approvals"). */
  pendingRequests?: number;
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  user,
  isSidebarCollapsed: collapsedByUser,
  branchesCount,
  activeTab,
  onTabChange,
  departmentsCount,
  designationsCount,
  employeesCount,
  groupsCount,
  usersCount,
  devicesCount = 0,
  pendingRequests = 0,
}) => {
  // On a phone the full menu would leave no room for the page, so it is always the icon rail.
  const isNarrow = useIsNarrowScreen();
  const isSidebarCollapsed = collapsedByUser || isNarrow;
  const [navSearch, setNavSearch] = useState<string>("");
  const closedNavSections = useUiStore((state) => state.closedNavSections);
  const setNavSectionOpen = useUiStore((state) => state.setNavSectionOpen);

  const role = (user?.role as Role) || Role.EMPLOYEE;
  const isMaster = role === Role.COMPANY_ADMIN;
  const can = useMemo(() => createCan(user), [user]);

  const canAccessSettings =
    isMaster || can("users", "read") || can("audit_logs", "read");

  const isSettingsActive =
    activeTab === "settings" ||
    activeTab === "users" ||
    activeTab === "permissions" ||
    activeTab === "audit" ||
    activeTab === "profile";

  // Dynamic Navigation Sections strictly scoped to User Role & Active Feature Toggles
  const allNavSections = useMemo((): NavSection[] => {
    // Strict employee portal: only their own records, nothing about the company.
    if (isEmployeePortal(user)) {
      return [
        {
          category: "My work",
          icon: LayoutDashboard,
          items: [
            { id: "dashboard", label: "My Dashboard", icon: LayoutDashboard },
            { id: "punches", label: "My Punches", icon: Zap },
          ],
        },
        {
          category: "Attendance",
          icon: CalendarCheck,
          items: [
            { id: "daily", label: "My Attendance", icon: CalendarCheck },
            { id: "shifts", label: "My Shifts", icon: Clock },
          ],
        },
        ...(user?.employeeId
          ? [{ category: "Requests", icon: FileText, items: [{ id: "my-requests", label: "My Requests", icon: Timer }] }]
          : []),
      ];
    }

    const sections: NavSection[] = [];

    // 1. OVERVIEW. Below this point every item follows its own module right only, so a
    // custom role sees exactly what its permission grid allows.
    const canReadPunches = can("punches", "read");
    sections.push({
      category: "Overview",
      icon: LayoutDashboard,
      items: [
        { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
        // Without the punches right, a person linked to an employee still sees their own.
        ...(canReadPunches || user?.employeeId
          ? [
              {
                id: "punches",
                label: punchesLabel({ canReadPunches, isManager: role === Role.MANAGER }),
                icon: Zap,
              },
            ]
          : []),
      ],
    });

    // 2. ORGANIZATION (AREA A): every item follows its own module
    const organizationItems: NavSection["items"] = [];
    if (can("branches", "read")) {
      organizationItems.push({ id: "branches", label: "Branches", icon: Building2, count: `${branchesCount}` });
    }
    if (can("departments", "read")) {
      organizationItems.push({ id: "departments", label: "Departments", icon: Users2, count: `${departmentsCount}` });
    }
    if (can("designations", "read")) {
      organizationItems.push({ id: "designations", label: "Designations", icon: Tag, count: `${designationsCount}` });
    }
    if (organizationItems.length > 0) {
      sections.push({ category: "Organization", icon: Building2, items: organizationItems });
    }

    // 3. WORKFORCE (AREA C): every item follows its own module
    const workforceItems: NavSection["items"] = [];
    if (can("employees", "read")) {
      workforceItems.push({
        id: "employees",
        label: role === Role.MANAGER ? "Department Staff" : "Employees",
        icon: UserCheck,
        count: `${employeesCount}`,
      });
    }
    if (can("employee_groups", "read")) {
      workforceItems.push({ id: "groups", label: "Employee Groups", icon: FolderKanban, count: `${groupsCount}` });
    }
    if (can("biometric_pins", "read")) {
      workforceItems.push({ id: "pins", label: "Biometric PINs", icon: Binary });
    }
    if (workforceItems.length > 0) {
      sections.push({ category: role === Role.MANAGER ? "My Department" : "Workforce", icon: Users, items: workforceItems });
    }

    // 4. DEVICES & HARDWARE (AREA D): every item follows its own module
    const deviceItems: NavSection["items"] = [];
    if (can("devices", "read")) {
      deviceItems.push({ id: "devices", label: "Devices", icon: Cpu, count: `${devicesCount}` });
    }
    if (can("broadcasts", "read")) {
      deviceItems.push({ id: "messages", label: "Broadcasts", icon: MessageSquare });
    }
    if (deviceItems.length > 0) {
      sections.push({ category: "Devices", icon: Cpu, items: deviceItems });
    }

    // 5. TIME & ATTENDANCE (AREA E): every item follows its own module
    const attendanceItems: NavSection["items"] = [];
    // One page with a step each for breaks, time tables, shifts and assignments.
    if (canReadAny(can, SHIFT_PAGE_MODULES)) {
      attendanceItems.push({ id: "shifts", label: "Shifts", icon: Clock });
    }
    // Breaks are the first step of the Shifts page (no separate menu item).
    if (can("daily_attendance", "read")) {
      attendanceItems.push({ id: "daily", label: "Daily Attendance", icon: CalendarCheck });
    }
    // Staff who are also employees (managers, HR, branch admins) see their own days too.
    if (user?.employeeId) {
      attendanceItems.push({ id: "my-attendance", label: "My Attendance", icon: CalendarCheck });
    }
    // Decides how attendance is judged, so it sits with Shifts rather than in Settings.
    if (can("policy_rules", "read")) {
      attendanceItems.push({ id: "rules", label: "Rules & Holidays", icon: Sliders });
      attendanceItems.push({ id: "alerts", label: "Alerts", icon: Bell });
    }
    if (can("reports", "read")) {
      attendanceItems.push({ id: "reports", label: "Reports", icon: BarChart3 });
    }
    if (attendanceItems.length > 0) {
      sections.push({ category: "Attendance", icon: CalendarCheck, items: attendanceItems });
    }

    // 6. REQUESTS & APPROVALS (AREA G): one page with a tab per request type.
    const approvalItems: NavSection["items"] = [];
    if (canReadAny(can, REQUEST_MODULES)) {
      approvalItems.push({
        id: "requests",
        label: "Requests",
        icon: FileText,
        count: pendingRequests ? `${pendingRequests}` : undefined,
      });
    }
    // Anyone linked to an employee record can ask for their own.
    if (user?.employeeId) {
      approvalItems.push({ id: "my-requests", label: "My Requests", icon: Timer });
    }
    if (approvalItems.length > 0) {
      sections.push({ category: "Approvals", icon: FileText, items: approvalItems });
    }

    // 7. SETTINGS & SECURITY (AREA B & G) - Strictly filtered.
    // The sidebar shows one pinned Settings link; these pages only list when searching.
    if (canAccessSettings) {
      const settingsItems: NavSection["items"] = [
        {
          id: "settings",
          label: "Settings overview",
          icon: Settings,
        },
      ];

      if (can("users", "read")) {
        settingsItems.push({
          id: "users",
          label: "Accounts",
          icon: Users,
          count: usersCount ? `${usersCount}` : undefined,
        });
      }

      // Role Permissions (RBAC): ONLY Company Admin
      if (isMaster) {
        settingsItems.push({
          id: "permissions",
          label: "Roles and permissions",
          icon: Shield,
        });
      }

      if (can("audit_logs", "read")) {
        settingsItems.push({
          id: "audit",
          label: "Activity log",
          icon: ShieldCheck,
        });
      }

      if (can("branches", "read")) {
        settingsItems.push({ id: "profile", label: "Workspace", icon: Building2 });
      }

      sections.push({
        category: SETTINGS_CATEGORY,
        icon: Settings,
        items: settingsItems,
      });
    }

    return sections;
  }, [
    role,
    can,
    isMaster,
    canAccessSettings,
    branchesCount,
    departmentsCount,
    designationsCount,
    employeesCount,
    groupsCount,
    usersCount,
    devicesCount,
    pendingRequests,
    user,
  ]);

  const activeCategory = useMemo(
    () => allNavSections.find((sec) => sec.items.some((item) => item.id === activeTab))?.category ?? null,
    [allNavSections, activeTab],
  );

  // Going to a page from elsewhere (header, overview cards) reveals its section
  useEffect(() => {
    if (activeCategory) setNavSectionOpen(activeCategory, true);
  }, [activeTab, activeCategory, setNavSectionOpen]);

  const isFiltering = navSearch.trim().length > 0;

  // Quick filter inside sidebar navigation
  const filteredNavSections = useMemo(() => {
    if (!navSearch.trim()) return allNavSections.filter((sec) => sec.category !== SETTINGS_CATEGORY);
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

  // The expanded sidebar: each section is a heading with its pages (icon and count) underneath.
  const menuItems = useMemo<BranchedMenuItem[]>(
    () =>
      filteredNavSections.map((sec) => ({
        label: sec.category,
        icon: <sec.icon className="h-[18px] w-[18px]" />,
        children: sec.items.map(({ id, label, count, icon: ItemIcon }) => ({
          value: id,
          label,
          icon: <ItemIcon className="h-4 w-4" />,
          badge: count,
        })),
      })),
    [filteredNavSections],
  );

  const initials = (user?.username || "AD").slice(0, 2).toUpperCase();
  const builtInDisplay = {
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
  // A company-made role shows its own name.
  const roleDisplay = user?.customRoleName ? { ...builtInDisplay, label: user.customRoleName } : builtInDisplay;

  return (
    <aside
      className={`${
        isSidebarCollapsed ? "w-[68px]" : "w-64"
      } bg-white border-r border-slate-200 flex flex-col shrink-0 min-h-0 h-full overflow-hidden transition-[width] duration-200 ease-in-out select-none`}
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
      <div className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3 [scrollbar-width:thin]">
        {isSidebarCollapsed ? (
          filteredNavSections.map((sec) => (
            <SidebarNavGroup key={sec.category} section={sec} activeTab={activeTab} onTabChange={onTabChange} />
          ))
        ) : (
          <BranchedMenu
            items={menuItems}
            indent={36}
            active={activeTab}
            open={menuItems.flatMap((sec, i) => (isFiltering || !closedNavSections.includes(sec.label) ? [i] : []))}
            onToggle={(i, open) => setNavSectionOpen(menuItems[i].label, open)}
            onSelect={onTabChange}
          />
        )}

        {filteredNavSections.length === 0 && (
          <div className="p-4 text-center text-xs text-slate-400">No matching pages</div>
        )}
      </div>

      {canAccessSettings && (
        <div className="shrink-0 border-t border-slate-100 px-3 py-2">
          <button
            type="button"
            onClick={() => onTabChange("settings")}
            title="Settings"
            aria-label={isSidebarCollapsed ? "Settings" : undefined}
            aria-current={isSettingsActive ? "page" : undefined}
            className={`group flex w-full items-center gap-3 rounded-lg py-2 text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
              isSidebarCollapsed ? "justify-center px-0" : "px-2.5"
            } ${
              isSettingsActive ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <Settings
              className={`h-[18px] w-[18px] shrink-0 ${
                isSettingsActive ? "text-blue-600" : "text-slate-400 group-hover:text-slate-600"
              }`}
            />
            {!isSidebarCollapsed && <span className="flex-1 truncate text-left">Settings</span>}
          </button>
        </div>
      )}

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
