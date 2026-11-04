import React from "react";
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
} from "lucide-react";

export interface NavSection {
  category: string;
  items: {
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    count?: string;
  }[];
}

interface DashboardSidebarProps {
  isSidebarCollapsed: boolean;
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
  const navItems: NavSection[] = [
    {
      category: "OVERVIEW",
      items: [
        { id: "dashboard", label: "Dashboard Hub", icon: LayoutDashboard, badge: "Live" },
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
        { id: "leaves", label: "Leave Requests", icon: FileText, count: "2 Pending" },
        { id: "overtime", label: "Overtime & Manual", icon: Timer },
      ],
    },
    {
      category: "ADMIN & SECURITY (AREA B & G)",
      items: [
        {
          id: "users",
          label: "Users & Roles (RBAC)",
          icon: Users,
          count: usersCount ? `${usersCount} Logins` : "Area B",
        },
        { id: "audit", label: "Security Audit Logs", icon: ShieldCheck },
        { id: "rules", label: "Policy Rule Sets", icon: Settings },
      ],
    },
  ];

  return (
    <aside
      className={`${
        isSidebarCollapsed ? "w-20" : "w-68"
      } bg-gradient-to-b from-[#f0f6ff] via-[#f5f9ff] to-[#f8fbff] border-r border-blue-100/90 flex flex-col shrink-0 transition-all duration-200 ease-in-out shadow-xs`}
    >
      {!isSidebarCollapsed ? (
        <div className="p-3 mx-3 mt-3 bg-white/95 border border-blue-200/80 shadow-xs rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-900/60">
              Tenant Organization
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.2 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Live Synced
            </span>
          </div>
          <p className="font-bold text-slate-800 text-xs truncate mt-1">Mphasis Biometric Global</p>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-blue-700 font-medium">
            <MapPin className="w-3 h-3 text-blue-500" />
            <span className="truncate">
              {selectedBranch !== "ALL" ? selectedBranch : `${branchesCount} Active Branches`}
            </span>
          </div>
        </div>
      ) : (
        <div className="py-3 flex justify-center border-b border-blue-100/80">
          <div
            className="w-10 h-10 rounded-xl bg-white text-blue-700 border border-blue-200 shadow-xs flex items-center justify-center font-bold text-xs"
            title="Mphasis Biometric Global"
          >
            MBG
          </div>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {navItems.map((sec, idx) => (
          <div
            key={idx}
            className={
              !isSidebarCollapsed
                ? "p-2 rounded-xl bg-white/75 border border-blue-100/90 shadow-2xs space-y-1"
                : "space-y-1"
            }
          >
            {!isSidebarCollapsed ? (
              <p className="px-2 py-0.5 text-[10px] font-bold text-blue-900/70 uppercase tracking-wider flex items-center justify-between">
                <span>{sec.category}</span>
              </p>
            ) : (
              <div className="my-2 border-t border-blue-100 mx-2" />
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
                  } py-2 rounded-lg font-medium transition-all duration-150 ${
                    isActive
                      ? "bg-blue-600 text-white shadow-xs font-semibold"
                      : "text-slate-700 hover:text-blue-700 hover:bg-white/90 bg-white/40"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${isActive ? "text-white" : "text-blue-600/75"}`}
                    />
                    {!isSidebarCollapsed && <span className="truncate text-xs">{item.label}</span>}
                  </div>

                  {!isSidebarCollapsed && item.badge && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${
                        isActive
                          ? "bg-blue-500 text-white"
                          : "bg-blue-50 text-blue-700 border border-blue-200"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}

                  {!isSidebarCollapsed && item.count && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                        isActive
                          ? "bg-blue-700 text-white"
                          : "bg-white/90 text-blue-700 border border-blue-200/80"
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
      </nav>
    </aside>
  );
};

