import { BrandMark } from "@/components/BrandMark";
import React, { useEffect, useState, useMemo } from "react";
import {
  CalendarDays,
  CalendarX2,
  LayoutDashboard,
  Zap,
  Building2,
  Users2,
  Tag,
  UserCheck,
  FolderKanban,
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
  PanelLeftClose,
  ChevronDown,
  ChevronsUpDown,
  Check,
  Globe,
  Building,
  LogOut,
} from "lucide-react";
import { Role, type AuthUser } from "@biometric/shared";
import { createCan } from "../../auth/lib/permissions";
import {
  canReadAny,
  isEmployeePortal,
  SHIFT_PAGE_MODULES,
} from "../../auth/hooks/usePermissions";
import { useUiStore } from "../../../stores/useUiStore";
import { punchesLabel } from "../page-copy";
import {
  BranchedMenu,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  type BranchedMenuItem,
} from "@biometric/ui";
import type { BranchItem } from "../../organization/services/organization.service";
import { useIsNarrowScreen } from "../../../lib/useIsNarrowScreen";
import { SidebarNavGroup } from "./SidebarNavGroup";

const SETTINGS_CATEGORY = "Settings";

/** The sidebar's labelled groups. Each section of the menu belongs to one; the order inside a group follows the menu. */
const NAV_GROUPS: { id: string; label: string; categories: string[] }[] = [
  { id: "daily", label: "Daily operation", categories: ["My work", "Overview", "Workforce", "My Department", "Attendance", "Reports", "Devices", "Approvals", "Requests"] },
  { id: "setup", label: "Setup", categories: ["Organization"] },
];

/** "DAILY OPERATION  -": a muted heading that folds its group of pages. */
/** A small heading over a group of menu sections. Not a button: every group is always open. */
const GroupLabel: React.FC<{ label: string }> = ({ label }) => (
  <p className="px-2.5 pb-1.5 pt-4 text-[11px] font-medium uppercase tracking-wider text-ink-3">{label}</p>
);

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
  /** Waiting requests per type (MANUAL_LOG, LEAVE, OVERTIME, TRAINING). */
  pendingByType?: Record<string, number>;
  /** For the branch switcher card under the logo. */
  branchesList: BranchItem[];
  onSelectBranch: (branch: string) => void;
  onLogout: () => void;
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
  pendingByType,
  onToggleSidebar,
  selectedBranch,
  branchesList,
  onSelectBranch,
  onLogout,
}) => {
  // On a phone the full menu would leave no room for the page, so it is always the icon rail.
  const isNarrow = useIsNarrowScreen();
  const isSidebarCollapsed = collapsedByUser || isNarrow;
  const closedNavSections = useUiStore((state) => state.closedNavSections);
  const setNavSectionOpen = useUiStore((state) => state.setNavSectionOpen);
  const openOnlyNavSection = useUiStore((state) => state.openOnlyNavSection);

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
    activeTab === "display";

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
    // The Biometric PINs page is not in the menu (the page itself and its permission stay).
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
      attendanceItems.push({ id: "holidays", label: "Holidays", icon: CalendarDays });
      attendanceItems.push({ id: "rules", label: "Rules", icon: Sliders });
      attendanceItems.push({ id: "alerts", label: "Alerts", icon: Bell });
    }
    if (attendanceItems.length > 0) {
      sections.push({ category: "Attendance", icon: CalendarCheck, items: attendanceItems });
    }
    // Reports is one page, so it is its own entry in the menu, not tucked inside Attendance.
    if (can("reports", "read")) {
      sections.push({ category: "Reports", icon: BarChart3, items: [{ id: "reports", label: "Reports", icon: BarChart3 }] });
    }

    // 6. REQUESTS & APPROVALS (AREA G): one page per request type, each with its own waiting count.
    const approvalItems: NavSection["items"] = [];
    const waiting = (type: string) => (pendingByType?.[type] ? `${pendingByType[type]}` : undefined);
    if (can("manual_logs", "read")) {
      approvalItems.push({ id: "manual-logs", label: "Manual Log", icon: FileText, count: waiting("MANUAL_LOG") });
    }
    if (can("leave_requests", "read")) {
      approvalItems.push({ id: "leave", label: "Employee Leave", icon: CalendarX2, count: waiting("LEAVE") });
    }
    if (can("overtime_requests", "read")) {
      approvalItems.push({ id: "overtime", label: "Overtime", icon: Timer, count: waiting("OVERTIME") });
    }
    if (can("training_requests", "read")) {
      approvalItems.push({ id: "training", label: "Training", icon: FileText, count: waiting("TRAINING") });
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
    pendingByType,
    user,
  ]);

  const activeCategory = useMemo(
    () => allNavSections.find((sec) => sec.items.some((item) => item.id === activeTab))?.category ?? null,
    [allNavSections, activeTab],
  );

  // Going to a page from elsewhere (header, overview cards) reveals its section
  useEffect(() => {
    if (activeCategory) openOnlyNavSection(activeCategory, allNavSections.map((s) => s.category));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a page change should re-open its section, not a count update
  }, [activeTab, activeCategory]);

  const filteredNavSections = useMemo(() => allNavSections.filter((sec) => sec.category !== SETTINGS_CATEGORY), [allNavSections]);

  // The menu split into its labelled groups (a section not named in any group goes under "Daily operation").
  const navGroups = useMemo(() => {
    const known = new Set(NAV_GROUPS.flatMap((g) => g.categories));
    return NAV_GROUPS.map((g) => ({
      ...g,
      sections: filteredNavSections.filter((sec) => g.categories.includes(sec.category) || (g.id === "daily" && !known.has(sec.category))),
    })).filter((g) => g.sections.length > 0);
  }, [filteredNavSections]);

  // The expanded sidebar: each section is a heading with its pages (icon and count) underneath.
  const toMenuItems = (sections: NavSection[]): BranchedMenuItem[] =>
    sections.map((sec) =>
      // A section that is just one page (Reports) is a plain entry, with nothing to open.
      sec.category === "Reports" && sec.items.length === 1
        ? { label: sec.category, icon: <sec.icon className="h-[18px] w-[18px]" />, value: sec.items[0].id }
        : {
            label: sec.category,
            icon: <sec.icon className="h-[18px] w-[18px]" />,
            // Pages are plain text under their section, like a tree.
            children: sec.items.map(({ id, label, count }) => ({ value: id, label, badge: count })),
          }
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

  // The bell opens the first approvals page this person can see.
  const REQUEST_PAGES = ["manual-logs", "leave", "overtime", "training"];
  const requestsPage = allNavSections.flatMap((sec) => sec.items).find((item) => REQUEST_PAGES.includes(item.id))?.id;
  const canOpenRequests = Boolean(requestsPage);

  const settingsButton = (
    <button
      type="button"
      onClick={() => onTabChange("settings")}
      title="Settings"
      aria-label={isSidebarCollapsed ? "Settings" : undefined}
      aria-current={isSettingsActive ? "page" : undefined}
      className={`group flex w-full items-center gap-3 rounded-full py-2 text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
        isSidebarCollapsed ? "justify-center px-0" : "px-2.5"
      } ${isSettingsActive ? "border border-white bg-white text-ink shadow-card" : "border border-transparent text-ink-2 hover:bg-row-hover hover:text-ink"}`}
    >
      <Settings className={`h-[18px] w-[18px] shrink-0 ${isSettingsActive ? "text-ink" : "text-ink-3 group-hover:text-ink-2"}`} />
      {!isSidebarCollapsed && <span className="flex-1 truncate text-left">Settings</span>}
    </button>
  );

  const employeePortal = isEmployeePortal(user);
  // Someone who can reach only one branch sees its name instead of a switcher.
  const isBranchScoped = branchesList.length <= 1 && role !== Role.COMPANY_ADMIN;
  const switcherTitle =
    selectedBranch !== "ALL"
      ? selectedBranch
      : isBranchScoped
        ? branchesList[0]?.name || "My branch"
        : user?.scope?.branchIds
          ? "All my branches"
          : "All branches";
  const switcherHint = isBranchScoped ? "Your branch" : `${branchesList.length} branch${branchesList.length === 1 ? "" : "es"}`;

  const switcherCard = (
    <span className="group flex w-full items-center gap-3 rounded-2xl border border-white bg-white p-2.5 text-left shadow-card transition-shadow group-hover:shadow-float">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary ring-1 ring-inset ring-primary/10">
        <Building className="h-[18px] w-[18px]" />
      </span>
      {!isSidebarCollapsed && (
        <>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-semibold uppercase leading-none tracking-wider text-ink-3">Branch</span>
            <span className="mt-1 block truncate text-[13px] font-semibold leading-tight text-ink">{switcherTitle}</span>
            <span className="block truncate text-[11px] leading-tight text-ink-3">{switcherHint}</span>
          </span>
          {!isBranchScoped && (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-ink-2 transition-colors group-hover:bg-primary-soft group-hover:text-primary">
              <ChevronsUpDown className="h-3.5 w-3.5" />
            </span>
          )}
        </>
      )}
    </span>
  );

  return (
    <aside
      className={`${
        isSidebarCollapsed ? "w-[72px]" : "w-60"
      } bg-transparent flex flex-col shrink-0 min-h-0 h-full overflow-hidden transition-[width] duration-200 ease-in-out select-none`}
    >
      {/* Brand + collapse */}
      <div className={`flex h-[72px] shrink-0 items-center ${isSidebarCollapsed ? "justify-center" : "justify-between px-4"}`}>
        {isSidebarCollapsed ? (
          <button
            type="button"
            onClick={onToggleSidebar}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-full"
          >
            <BrandMark className="h-9 w-9" />
          </button>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] shadow-glow">
                <BrandMark className="h-10 w-10" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[17px] font-bold leading-none tracking-tight text-ink">Biotec</p>
                <p className="mt-1 truncate text-[11px] leading-none text-ink-3">Attendance, in sync</p>
              </div>
            </div>
            {onToggleSidebar && !isNarrow && (
              <button
                type="button"
                onClick={onToggleSidebar}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="rounded-full bg-white p-1.5 text-ink-2 shadow-card hover:bg-row-hover hover:text-ink transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                <PanelLeftClose className="h-[18px] w-[18px]" />
              </button>
            )}
          </>
        )}
      </div>

      {/* Branch switcher */}
      {!employeePortal && (
        <div className={isSidebarCollapsed ? "px-3 pb-2" : "px-3 pb-3"}>
          {isBranchScoped ? (
            switcherCard
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="group w-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30" title={switcherTitle}>
                  {switcherCard}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side={isSidebarCollapsed ? "right" : "bottom"} className="w-60 p-1.5 max-h-80 overflow-y-auto">
                <DropdownMenuLabel>Switch branch</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => onSelectBranch("ALL")} className="cursor-pointer flex items-center gap-2">
                  <Globe className="h-4 w-4 text-ink-3" />
                  <span className="flex-1">{user?.scope && user.scope.branchIds ? "All my branches" : "All branches"}</span>
                  {selectedBranch === "ALL" && <Check className="h-4 w-4 text-primary" />}
                </DropdownMenuItem>
                {branchesList.length > 0 && <DropdownMenuSeparator />}
                {branchesList.map((b) => (
                  <DropdownMenuItem key={b.id} onClick={() => onSelectBranch(b.name)} className="cursor-pointer flex items-center gap-2">
                    <Building className="h-4 w-4 text-ink-3" />
                    <span className="flex-1 truncate">{b.name}</span>
                    {selectedBranch.toLowerCase() === b.name.toLowerCase() && <Check className="h-4 w-4 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {isSidebarCollapsed ? (
          <div className="space-y-0.5">
            {filteredNavSections.map((sec) => (
              <SidebarNavGroup key={sec.category} section={sec} activeTab={activeTab} onTabChange={onTabChange} />
            ))}
          </div>
        ) : (
          <>
            {navGroups.map((group) => {
              const items = toMenuItems(group.sections);
              return (
                <div key={group.id}>
                  <GroupLabel label={group.label} />
                  <BranchedMenu
                    items={items}
                    indent={36}
                    active={activeTab}
                    open={items.flatMap((sec, i) => (!closedNavSections.includes(sec.label) ? [i] : []))}
                    onToggle={(i, open) => (open ? openOnlyNavSection(items[i].label, allNavSections.map((s) => s.category)) : setNavSectionOpen(items[i].label, false))}
                    onSelect={onTabChange}
                  />
                </div>
              );
            })}

            {canAccessSettings && (
              <div>
                <GroupLabel label="System options" />
                {settingsButton}
              </div>
            )}
          </>
        )}
        {isSidebarCollapsed && canAccessSettings && <div className="pt-1">{settingsButton}</div>}

        {filteredNavSections.length === 0 && <div className="p-4 text-center text-xs text-ink-3">No pages available</div>}
      </div>

      {/* Notifications: what is waiting for this person (pending requests) */}
      {canOpenRequests && (
        <div className="shrink-0 px-3 pb-1">
          <button
            type="button"
            onClick={() => requestsPage && onTabChange(requestsPage)}
            title={pendingRequests > 0 ? `${pendingRequests} requests waiting` : "Notifications"}
            className={`group flex w-full items-center gap-3 rounded-full border border-transparent py-2 text-[13px] font-medium text-ink-2 transition-colors hover:bg-row-hover hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
              isSidebarCollapsed ? "justify-center px-0" : "px-2.5"
            }`}
          >
            <span className="relative">
              <Bell className="h-[18px] w-[18px] shrink-0 text-ink-3 group-hover:text-ink-2" />
              {isSidebarCollapsed && pendingRequests > 0 && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500" />}
            </span>
            {!isSidebarCollapsed && (
              <>
                <span className="flex-1 truncate text-left">Notifications</span>
                {pendingRequests > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-semibold text-white">
                    {pendingRequests > 99 ? "99+" : pendingRequests}
                  </span>
                )}
              </>
            )}
          </button>
        </div>
      )}

      {/* Account */}
      <div className="shrink-0 p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={`flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-row-hover transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                isSidebarCollapsed ? "justify-center" : ""
              }`}
              title={`${user?.username} (${roleDisplay.label})`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">{initials}</span>
              {!isSidebarCollapsed && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium leading-tight text-ink">{user?.username || "admin"}</span>
                    <span className="block truncate text-[11px] leading-tight text-ink-3">{roleDisplay.label}</span>
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-ink-3" />
                </>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="w-56 p-1.5">
            <div className="px-2 py-2">
              <p className="text-sm font-semibold text-ink">{user?.username}</p>
              {user?.email && <p className="truncate text-xs text-ink-2">{user.email}</p>}
              <p className="mt-0.5 text-xs text-ink-3">{roleDisplay.label}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onLogout} className="cursor-pointer font-medium text-bad">
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
};
