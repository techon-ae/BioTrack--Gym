import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Fingerprint,
  MapPin,
  Globe,
  Building,
  Search,
  Volume2,
  VolumeX,
  ChevronDown,
  LogOut,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  toast,
} from "@biometric/ui";
import type { BranchItem } from "../../organization/services/organization.service";
import type { AuthUser } from "@biometric/shared";

interface DashboardHeaderProps {
  isSidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  branchesList: BranchItem[];
  selectedBranch: string;
  onSelectBranch: (branch: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  currentTime: string;
  currentDate: string;
  user: AuthUser | null;
  onLogout: () => void;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  isSidebarCollapsed,
  onToggleSidebar,
  branchesList,
  selectedBranch,
  onSelectBranch,
  searchQuery,
  onSearchChange,
  soundEnabled,
  onToggleSound,
  currentTime,
  currentDate,
  user,
  onLogout,
}) => {
  return (
    <header className="bg-white border-b border-slate-200/80 sticky top-0 z-30 shadow-xs">
      <div className="px-4 sm:px-6 lg:px-8 flex justify-between items-center h-16 gap-4">
        {/* Logo & Corporate ID */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={onToggleSidebar}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors focus:outline-none"
            title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {isSidebarCollapsed ? (
              <ChevronRight className="w-5 h-5 text-slate-600" />
            ) : (
              <ChevronLeft className="w-5 h-5 text-slate-600" />
            )}
          </button>

          <div className="w-9 h-9 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-xl flex items-center justify-center text-white shadow-xs font-black text-lg">
            <Fingerprint className="w-5 h-5" />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-base text-slate-900 tracking-tight">
                Biometric <span className="text-blue-600">Mphasis</span>
              </span>
              <span className="bg-blue-50 text-blue-700 text-[10px] font-semibold px-2 py-0.5 rounded-md border border-blue-200/80 font-mono">
                mphasis-demo
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium flex items-center gap-1">
              <MapPin className="w-3 h-3 text-slate-400" />
              Multi-Branch Enterprise • Live Active
            </p>
          </div>
        </div>

        {/* Center Dynamic Branch Switcher / Scoped Indicator */}
        {user?.role === "BRANCH_ADMIN" || user?.role === "EMPLOYEE" ? (
          <div className="hidden lg:flex items-center gap-2 bg-blue-50/80 border border-blue-200/90 px-3 py-1.5 rounded-xl text-xs font-semibold text-blue-700 shadow-2xs">
            <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Assigned Branch: {selectedBranch !== "ALL" ? selectedBranch : (branchesList[0]?.name || "Local Branch")}</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-200/60 text-blue-800 font-bold ml-1">
              Branch Scoped
            </span>
          </div>
        ) : (
          <div className="hidden lg:flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/70">
            <button
              onClick={() => onSelectBranch("ALL")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                selectedBranch === "ALL"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              All Branches ({branchesList.length})
            </button>
            {branchesList.map((b) => (
              <button
                key={b.id}
                onClick={() => onSelectBranch(b.name)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                  selectedBranch.toLowerCase() === b.name.toLowerCase()
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Building className="w-3.5 h-3.5" />
                {b.name}
              </button>
            ))}
          </div>
        )}

        {/* Search Bar */}
        <div className="hidden md:flex items-center relative flex-1 max-w-xs">
          <Search className="w-4 h-4 absolute left-3 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search punches, staff, devices..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full bg-slate-100/90 text-slate-800 text-xs pl-9 pr-3 py-1.5 rounded-lg border border-slate-200/80 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 text-xs text-slate-400 hover:text-slate-600"
            >
              &times;
            </button>
          )}
        </div>

        {/* Right Tools & Profile */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => {
              onToggleSound();
              toast.info(soundEnabled ? "Punch chime muted" : "Punch chime enabled");
            }}
            className={`p-2 rounded-lg border text-xs transition-colors ${
              soundEnabled
                ? "bg-blue-50 border-blue-200 text-blue-600"
                : "bg-slate-100 border-slate-200 text-slate-400"
            }`}
            title={soundEnabled ? "Mute punch chime" : "Enable punch chime"}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <div className="hidden xl:block text-right">
            <span className="text-xs font-semibold text-slate-800 block">
              {currentTime || "11:30:00 AM"}
            </span>
            <span className="text-[11px] text-slate-400 block font-medium">
              {currentDate || "Tuesday, Nov 3"}
            </span>
          </div>

          <div className="h-6 w-px bg-slate-200 hidden sm:block" />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-slate-100 transition-colors text-left focus:outline-none">
                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs">
                  {(user?.username || "A").substring(0, 2).toUpperCase()}
                </div>
                <div className="text-right text-xs hidden sm:block">
                  <p className="font-semibold text-slate-800 leading-tight">
                    {user?.username || "admin"}
                  </p>
                  <p className="text-[10px] text-blue-600 font-medium uppercase tracking-wider">
                    {user?.role?.replace("_", " ") || "Company Admin"}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-2">
              <DropdownMenuLabel>Session Context</DropdownMenuLabel>
              <div className="px-2 py-1 text-xs text-slate-500">
                <p className="font-semibold text-slate-800">{user?.username}</p>
                <p className="text-[11px] text-slate-400 truncate">
                  {user?.email || "admin@mphasis.com"}
                </p>
                <p className="text-[10px] font-mono text-blue-600 mt-1">Tenant: mphasis-demo</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={onLogout}
                className="text-rose-600 font-medium cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 mr-2" />
                Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
};

