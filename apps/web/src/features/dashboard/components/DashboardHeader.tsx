import React, { useEffect, useRef } from "react";
import {
  PanelLeftClose,
  PanelLeftOpen,
  MapPin,
  Globe,
  Building,
  Search,
  Volume2,
  VolumeX,
  ChevronDown,
  Check,
  LogOut,
  X,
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
import { LiveClock } from "./LiveClock";
import { isEmployeePortal } from "../../auth/hooks/usePermissions";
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
  user,
  onLogout,
}) => {
  const searchRef = useRef<HTMLInputElement>(null);

  // Ctrl/Cmd + K focuses the search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The employee portal shows neither the branch switcher nor the company-wide search.
  const employeePortal = isEmployeePortal(user);
  // Someone who can reach only one branch sees its name instead of a switcher.
  const isBranchScoped = branchesList.length <= 1 && user?.role !== "COMPANY_ADMIN";
  const initials = (user?.username || "A").slice(0, 2).toUpperCase();
  const roleLabel = (user?.role || "").replace(/_/g, " ").toLowerCase();
  const branchLabel =
    selectedBranch !== "ALL"
      ? selectedBranch
      : isBranchScoped
      ? branchesList[0]?.name || "My branch"
      : user?.scope?.branchIds ? "All my branches" : "All branches";

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="px-4 sm:px-6 flex items-center h-14 gap-3">
        <button
          onClick={onToggleSidebar}
          className="hidden md:block p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isSidebarCollapsed ? (
            <PanelLeftOpen className="w-5 h-5" />
          ) : (
            <PanelLeftClose className="w-5 h-5" />
          )}
        </button>

        {/* Branch switcher */}
        {employeePortal ? null : isBranchScoped ? (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700">
            <MapPin className="w-4 h-4 text-slate-400" />
            <span className="font-medium truncate max-w-[180px]">{branchLabel}</span>
          </div>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 text-sm text-slate-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40">
                {selectedBranch === "ALL" ? (
                  <Globe className="w-4 h-4 text-slate-400" />
                ) : (
                  <Building className="w-4 h-4 text-slate-400" />
                )}
                <span className="font-medium truncate max-w-[180px]">{branchLabel}</span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60 p-1.5 max-h-80 overflow-y-auto">
              <DropdownMenuLabel>Switch branch</DropdownMenuLabel>
              <DropdownMenuItem
                onClick={() => onSelectBranch("ALL")}
                className="cursor-pointer flex items-center gap-2"
              >
                <Globe className="w-4 h-4 text-slate-400" />
                <span className="flex-1">{user?.scope && user.scope.branchIds ? "All my branches" : "All branches"}</span>
                {selectedBranch === "ALL" && <Check className="w-4 h-4 text-blue-600" />}
              </DropdownMenuItem>
              {branchesList.length > 0 && <DropdownMenuSeparator />}
              {branchesList.map((b) => (
                <DropdownMenuItem
                  key={b.id}
                  onClick={() => onSelectBranch(b.name)}
                  className="cursor-pointer flex items-center gap-2"
                >
                  <Building className="w-4 h-4 text-slate-400" />
                  <span className="flex-1 truncate">{b.name}</span>
                  {selectedBranch.toLowerCase() === b.name.toLowerCase() && (
                    <Check className="w-4 h-4 text-blue-600" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Search (company-wide, so not in the employee portal) */}
        <div className={employeePortal ? "hidden" : "hidden md:flex items-center relative flex-1 max-w-md ml-2"}>
          <Search className="w-4 h-4 absolute left-3 text-slate-400 pointer-events-none" />
          <input
            ref={searchRef}
            type="text"
            placeholder="Search staff, punches, devices"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full bg-slate-50 text-slate-800 text-sm pl-9 pr-16 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:text-slate-400"
          />
          {searchQuery ? (
            <button
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 p-0.5 rounded text-slate-400 hover:text-slate-700"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <kbd className="absolute right-2.5 text-[10px] font-medium text-slate-400 border border-slate-200 rounded px-1.5 py-0.5 bg-white">
              Ctrl K
            </kbd>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto shrink-0">
          <LiveClock />

          <button
            onClick={() => {
              onToggleSound();
              toast.info(soundEnabled ? "Punch chime muted" : "Punch chime enabled");
            }}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
            title={soundEnabled ? "Mute punch chime" : "Enable punch chime"}
            aria-label={soundEnabled ? "Mute punch chime" : "Enable punch chime"}
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-slate-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-semibold flex items-center justify-center text-xs">
                  {initials}
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 p-1.5">
              <div className="px-2 py-2">
                <p className="text-sm font-semibold text-slate-900">{user?.username}</p>
                <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                <p className="text-xs text-slate-400 capitalize mt-0.5">{roleLabel}</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={onLogout}
                className="text-rose-600 font-medium cursor-pointer"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
};
