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
  Radio,
  X,
} from "lucide-react";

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
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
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
}) => {
  const [navSearch, setNavSearch] = useState<string>("");

  const isSettingsActive =
    activeTab === "settings" ||
    activeTab === "users" ||
    activeTab === "permissions" ||
    activeTab === "audit" ||
    activeTab === "rules" ||
    activeTab === "profile";

  const allNavSections: NavSection[] = [
    {
      category: "OVERVIEW",
      items: [
        { id: "dashboard", label: "Dashboard Hub", icon: LayoutDashboard, badge: "Live", isLive: true },
        { id: "punches", label: "Real-time Punches", icon: Zap },
      ],
    },
    {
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
    },
    {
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
    },
    {
      category: "DEVICES & HARDWARE (AREA D)",
      items: [
        { id: "devices", label: "Terminals (Port 4370)", icon: Cpu, count: "4 Online" },
        { id: "messages", label: "Terminal Broadcasts", icon: MessageSquare },
      ],
    },
    {
      category: "TIME & ATTENDANCE (AREA E)",
      items: [
        { id: "shifts", label: "Shifts & Timetables", icon: Clock },
        { id: "daily", label: "Daily Attendance", icon: CalendarCheck },
        { id: "breaks", label: "Break Times", icon: Coffee },
      ],
    },
    {
      category: "LEAVES & APPROVALS (AREA F)",
      items: [
        {
          id: "leaves",
          label: "Leave Requests",
          icon: FileText,
          count: "2 Pending",
          isPending: true,
        },
        { id: "overtime", label: "Overtime & Manual", icon: Timer },
      ],
    },
    {
      category: "SETTINGS & SECURITY (AREA B & G)",
      items: [
        {
          id: "settings",
          label: "Settings Hub",
          icon: Settings,
          badge: "Hub",
        },
        {
          id: "users",
          label: "Users & Accounts",
          icon: Users,
          count: usersCount ? `${usersCount} Logins` : "Area B",
        },
        {
          id: "permissions",
          label: "Role Permissions (RBAC)",
          icon: Shield,
        },
        { id: "audit", label: "Security Audit Logs", icon: ShieldCheck },
        { id: "rules", label: "Policy Rule Sets", icon: Sliders },
      ],
    },
  ];

  // Optional quick filter inside sidebar navigation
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
                {selectedBranch !== "ALL" ? selectedBranch : `${branchesCount} Active Branches`}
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

      {/* 3. Sleek Vertical Navigation List */}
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
                  onClick={() => onTabChange(item.id)}
                  title={isSidebarCollapsed ? item.label : undefined}
                  className={`w-full flex items-center ${
                    isSidebarCollapsed ? "justify-center px-2" : "justify-between px-2.5"
                  } py-2 rounded-xl font-medium transition-all duration-150 ${
                    isActive
                      ? "bg-blue-600 text-white shadow-xs font-semibold"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 bg-transparent"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isActive ? "text-white" : "text-slate-400 group-hover:text-blue-600"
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
            No matching modules found
          </div>
        )}
      </nav>

      {/* 4. Pinned User Account & System Status Footer */}
      <div className="p-2.5 border-t border-slate-200/80 bg-slate-50/50 shrink-0">
        {!isSidebarCollapsed ? (
          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-2xs">
                AD
              </div>
              <div className="min-w-0 flex-1">
                <span className="font-bold text-slate-900 text-xs block truncate leading-tight">
                  admin
                </span>
                <span className="text-[10px] text-purple-700 font-semibold bg-purple-50 px-1 py-0.2 rounded border border-purple-200/60 inline-block leading-none mt-0.5">
                  Company Admin
                </span>
              </div>
            </div>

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
          </div>
        ) : (
          <div className="flex justify-center">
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
          </div>
        )}
      </div>
    </aside>
  );
};
