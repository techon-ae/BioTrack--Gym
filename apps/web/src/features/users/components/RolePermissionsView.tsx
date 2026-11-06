import React, { useState, useEffect, useMemo } from "react";
import {
  Building2,
  Users,
  Cpu,
  Clock,
  CheckCircle2,
  Download,
  Zap,
  Save,
  Info,
  Lock,
  Sparkles,
  Sliders,
  Table,
  Check,
  RotateCcw,
  Search,
  Undo2,
} from "lucide-react";
import {
  Card,
  Button,
  Switch,
  Input,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from "@biometric/ui";
import {
  Role,
  type RolePermissionsConfig,
  DEFAULT_ROLE_PERMISSIONS,
} from "@biometric/shared";
import { usersApi } from "../services/users.service";

interface FeatureDefinition {
  key: keyof Omit<RolePermissionsConfig, "role">;
  label: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  enabledEffect: string;
  disabledEffect: string;
  scopeNotes: Record<Role, string>;
}

const FEATURE_DEFINITIONS: FeatureDefinition[] = [
  {
    key: "canManageStructure",
    label: "Organization Structure (Branches & Departments)",
    category: "AREA A",
    icon: Building2,
    description: "Authority to create and modify branch sites, department hierarchies, and employee designations.",
    enabledEffect: "Can create, edit, and configure branches, departments, and job titles.",
    disabledEffect: "Organization structure views become strictly read-only or hidden.",
    scopeNotes: {
      COMPANY_ADMIN: "Full cross-company administrative authority",
      HR_ADMIN: "Can manage departments and designations company-wide",
      BRANCH_ADMIN: "Restricted: Cannot alter company-level branch structures",
      MANAGER: "Restricted: Department structure managed by company leadership",
      EMPLOYEE: "Restricted: Self-service employee portal only",
    },
  },
  {
    key: "canManageWorkforce",
    label: "Workforce Directory & Biometric Profiles",
    category: "AREA A & C",
    icon: Users,
    description: "Authority to onboard employees, issue biometric PINs, handle transfers, and manage rosters.",
    enabledEffect: "Can add new personnel, update employee details, assign groups, and manage terminations.",
    disabledEffect: "Cannot add or edit employee records; can only view employee contacts.",
    scopeNotes: {
      COMPANY_ADMIN: "Full cross-branch workforce management",
      HR_ADMIN: "Company-wide workforce onboarding, leaves, and staff profiles",
      BRANCH_ADMIN: "Scoped strictly to personnel belonging to their assigned branch",
      MANAGER: "Scoped strictly to personnel reporting to their department",
      EMPLOYEE: "Restricted: Can only update personal self-service profile details",
    },
  },
  {
    key: "canManageDevices",
    label: "Biometric Hardware Terminals (Port 4370 TCP/IP)",
    category: "AREA D",
    icon: Cpu,
    description: "Authority to configure biometric terminal devices, run direct sync, and broadcast screen notices.",
    enabledEffect: "Can trigger sync commands, check terminal socket status, and send broadcast alerts.",
    disabledEffect: "Device hardware console is hidden to prevent unauthorized hardware configuration.",
    scopeNotes: {
      COMPANY_ADMIN: "Full direct access to all hardware terminals company-wide",
      HR_ADMIN: "Hardware typically managed by IT/Branch engineering",
      BRANCH_ADMIN: "Can manage and sync physical readers installed at their branch site",
      MANAGER: "Restricted: Hardware managed by site administrators",
      EMPLOYEE: "Restricted: Devices are managed by infrastructure teams",
    },
  },
  {
    key: "canManageShifts",
    label: "Shifts, Timetables & Monthly Rosters",
    category: "AREA E",
    icon: Clock,
    description: "Authority to define work shifts, grace periods, break intervals, and assign schedule rosters.",
    enabledEffect: "Can configure shift timetables, assign groups to shifts, and override calendar schedules.",
    disabledEffect: "Can only view existing assigned shifts without modification permissions.",
    scopeNotes: {
      COMPANY_ADMIN: "Full company shift policy and roster creation",
      HR_ADMIN: "Company-wide shift scheduling and timetable governance",
      BRANCH_ADMIN: "Can assign branch staff to designated local branch shifts",
      MANAGER: "Can view department rosters; modifications require approval",
      EMPLOYEE: "Restricted: Can only view personal shift assignments",
    },
  },
  {
    key: "canApproveRequests",
    label: "Workflow Approvals (Leaves, OT & Missing Punches)",
    category: "AREA F",
    icon: CheckCircle2,
    description: "Authority to accept or decline employee leave applications, overtime hours, and punch adjustments.",
    enabledEffect: "Can review pending employee requests, approve with remarks, or reject with cause.",
    disabledEffect: "Cannot approve or reject requests; workflow submissions bypass or require higher approval.",
    scopeNotes: {
      COMPANY_ADMIN: "Master override approval across all company departments and branches",
      HR_ADMIN: "Second-tier/Final HR approval on company leaves and overtime claims",
      BRANCH_ADMIN: "Site-level approval on branch employee requests and overtime",
      MANAGER: "Primary first-line approval for immediate direct report employees",
      EMPLOYEE: "Restricted: Can only submit requests for personal attendance",
    },
  },
  {
    key: "canExportReports",
    label: "Attendance Data & Report Exports",
    category: "AREA G",
    icon: Download,
    description: "Authority to generate and export raw punch logs, monthly attendance summaries, and CSV/Excel audits.",
    enabledEffect: "Can export attendance datasets, daily muster rolls, and payroll-ready audit summaries.",
    disabledEffect: "Export buttons are disabled to protect employee attendance logs from data leakage.",
    scopeNotes: {
      COMPANY_ADMIN: "Unrestricted export across all branches and entire company history",
      HR_ADMIN: "Export company-wide timesheets, overtime tallies, and muster reports",
      BRANCH_ADMIN: "Export attendance datasets scoped strictly to their assigned branch",
      MANAGER: "Restricted by default: Department summaries available in dashboard",
      EMPLOYEE: "Restricted: Can only view personal monthly attendance summary",
    },
  },
  {
    key: "canViewPunches",
    label: "Collected Punches (Raw Device Logs)",
    category: "PUNCH COLLECTION",
    icon: Zap,
    description: "Authority to read the raw punches that biometric devices send to the system, including unmatched PINs.",
    enabledEffect: "The Punches screen shows collected punches (branch-scoped for Branch Admins). Workforce and device managers can always see them.",
    disabledEffect: "Cannot open the company punch log unless the role already manages workforce or devices.",
    scopeNotes: {
      COMPANY_ADMIN: "All punches across every branch",
      HR_ADMIN: "All punches across every branch",
      BRANCH_ADMIN: "Only punches from devices in their own branch",
      MANAGER: "Off by default. If granted, sees company-wide punches, so grant with care",
      EMPLOYEE: "Not available. Employees see only their own punches",
    },
  },
];

interface RoleTabMeta {
  role: Role;
  label: string;
  badge: string;
  desc: string;
  isMaster?: boolean;
}

const ALL_ROLES_VIEW: RoleTabMeta[] = [
  {
    role: Role.COMPANY_ADMIN,
    label: "Company Admin",
    badge: "Master",
    desc: "Unrestricted master authority across all branches, users, and hardware.",
    isMaster: true,
  },
  {
    role: Role.BRANCH_ADMIN,
    label: "Branch Admin",
    badge: "Branch Scoped",
    desc: "Oversees local branch staff, terminal devices, and site operations.",
  },
  {
    role: Role.HR_ADMIN,
    label: "HR Admin",
    badge: "Company Wide",
    desc: "Manages company workforce, shift timetables, and attendance exports.",
  },
  {
    role: Role.MANAGER,
    label: "Dept Manager",
    badge: "Dept Scoped",
    desc: "Supervises direct team members, monitors punches, and approves leaves.",
  },
  {
    role: Role.EMPLOYEE,
    label: "Employee",
    badge: "Self Service",
    desc: "Accesses personal portal to view attendance, punch history, and leaves.",
  },
];

export const RolePermissionsView: React.FC = () => {
  const [selectedRole, setSelectedRole] = useState<Role>(Role.BRANCH_ADMIN);
  const [activeSubTab, setActiveSubTab] = useState<string>("toggles");
  const [permissionsState, setPermissionsState] = useState<Record<Role, RolePermissionsConfig>>({} as any);
  const [savedState, setSavedState] = useState<Record<Role, RolePermissionsConfig>>({} as any);
  const [, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [searchFilter, setSearchFilter] = useState<string>("");

  const hasChanges = useMemo(() => {
    if (!permissionsState || !savedState) return false;
    return JSON.stringify(permissionsState) !== JSON.stringify(savedState);
  }, [permissionsState, savedState]);

  const hasCurrentRoleChanges = useMemo(() => {
    if (!permissionsState[selectedRole] || !savedState[selectedRole]) return false;
    return JSON.stringify(permissionsState[selectedRole]) !== JSON.stringify(savedState[selectedRole]);
  }, [permissionsState, savedState, selectedRole]);

  useEffect(() => {
    loadPermissions();
  }, []);

  const loadPermissions = async () => {
    setIsLoading(true);
    try {
      const data = await usersApi.getRolePermissions();
      if (Array.isArray(data) && data.length > 0) {
        const map: Record<Role, RolePermissionsConfig> = {} as any;
        data.forEach((p) => {
          map[p.role] = p;
        });
        setPermissionsState(map);
        setSavedState(JSON.parse(JSON.stringify(map)));
      } else {
        throw new Error("No permissions data received");
      }
    } catch {
      const fallback: Record<Role, RolePermissionsConfig> = {} as any;
      Object.keys(DEFAULT_ROLE_PERMISSIONS).forEach((r) => {
        const roleKey = r as Role;
        fallback[roleKey] = {
          role: roleKey,
          ...DEFAULT_ROLE_PERMISSIONS[roleKey],
        };
      });
      setPermissionsState(fallback);
      setSavedState(JSON.parse(JSON.stringify(fallback)));
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggle = (role: Role, featureKey: keyof Omit<RolePermissionsConfig, "role">, newValue: boolean) => {
    if (role === Role.COMPANY_ADMIN) return;

    setPermissionsState((prev) => {
      const currentRoleConfig = prev[role] || {
        role,
        ...DEFAULT_ROLE_PERMISSIONS[role],
      };
      return {
        ...prev,
        [role]: {
          ...currentRoleConfig,
          [featureKey]: newValue,
        },
      };
    });
  };

  const handlePresetApply = (preset: "default" | "readonly" | "full") => {
    if (selectedRole === Role.COMPANY_ADMIN) return;

    let updated: Omit<RolePermissionsConfig, "role">;
    if (preset === "default") {
      updated = { ...DEFAULT_ROLE_PERMISSIONS[selectedRole] };
    } else if (preset === "readonly") {
      updated = {
        canManageStructure: false,
        canManageWorkforce: false,
        canManageDevices: false,
        canManageShifts: false,
        canApproveRequests: selectedRole !== Role.EMPLOYEE,
        canExportReports: false,
        canViewPunches: false,
      };
    } else {
      updated = {
        canManageStructure: true,
        canManageWorkforce: true,
        canManageDevices: true,
        canManageShifts: true,
        canApproveRequests: true,
        canExportReports: true,
        canViewPunches: true,
      };
    }

    setPermissionsState((prev) => ({
      ...prev,
      [selectedRole]: {
        role: selectedRole,
        ...updated,
      },
    }));
    toast.info(`Applied ${preset.toUpperCase()} preset to ${selectedRole}. Click "Save Permissions" to commit.`);
  };

  const handleDiscardCurrentRole = () => {
    if (!savedState[selectedRole]) return;
    setPermissionsState((prev) => ({
      ...prev,
      [selectedRole]: JSON.parse(JSON.stringify(savedState[selectedRole])),
    }));
    toast.info(`Reverted unsaved edits for ${selectedRole}`);
  };

  const handleDiscardAll = () => {
    setPermissionsState(JSON.parse(JSON.stringify(savedState)));
    toast.info("Reverted all unsaved edits across all roles.");
  };

  const handleSaveRole = async (roleToSave: Role) => {
    if (roleToSave === Role.COMPANY_ADMIN) return;
    setIsSaving(true);
    try {
      const currentConfig = permissionsState[roleToSave];
      const res = await usersApi.updateRolePermissions(roleToSave, currentConfig);
      setPermissionsState((prev) => ({
        ...prev,
        [roleToSave]: res,
      }));
      setSavedState((prev) => ({
        ...prev,
        [roleToSave]: res,
      }));
      toast.success(`Feature permissions updated for ${roleToSave}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to save permissions");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAllRoles = async () => {
    setIsSaving(true);
    try {
      const configurableRoles = [Role.BRANCH_ADMIN, Role.HR_ADMIN, Role.MANAGER, Role.EMPLOYEE];
      await Promise.all(
        configurableRoles.map((r) => {
          const config = permissionsState[r];
          if (config) {
            return usersApi.updateRolePermissions(r, config);
          }
          return Promise.resolve();
        })
      );
      setSavedState(JSON.parse(JSON.stringify(permissionsState)));
      toast.success("All role feature permissions saved successfully!");
    } catch (err: any) {
      toast.error(err.message || "Failed to save permissions");
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetRole = async (roleToReset: Role) => {
    if (roleToReset === Role.COMPANY_ADMIN) return;
    setIsSaving(true);
    try {
      const res = await usersApi.resetRolePermissions(roleToReset);
      setPermissionsState((prev) => ({
        ...prev,
        [roleToReset]: res,
      }));
      setSavedState((prev) => ({
        ...prev,
        [roleToReset]: res,
      }));
      toast.success(`Permissions reset to standard defaults for ${roleToReset}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to reset permissions");
    } finally {
      setIsSaving(false);
    }
  };

  const filteredFeatures = useMemo(() => {
    if (!searchFilter.trim()) return FEATURE_DEFINITIONS;
    const q = searchFilter.toLowerCase();
    return FEATURE_DEFINITIONS.filter(
      (f) =>
        f.label.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  }, [searchFilter]);

  const isMasterSelected = selectedRole === Role.COMPANY_ADMIN;
  const currentRoleMeta = ALL_ROLES_VIEW.find((r) => r.role === selectedRole) || ALL_ROLES_VIEW[1];

  const currentConfig = isMasterSelected
    ? { role: Role.COMPANY_ADMIN, ...DEFAULT_ROLE_PERMISSIONS[Role.COMPANY_ADMIN] }
    : permissionsState[selectedRole] || {
        role: selectedRole,
        ...DEFAULT_ROLE_PERMISSIONS[selectedRole],
      };

  return (
    <div className="space-y-5">
      {/* 1. Unified RBAC Control Header Card (Consolidates Role Pills, Mode Switcher, Context & Actions) */}
      <Card className="p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs space-y-4">
        {/* Row 1: Role Pills + View Mode Switcher */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* 5 Role Selection Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-slate-100/80 p-1.5 rounded-xl border border-slate-200/70">
            {ALL_ROLES_VIEW.map((r) => {
              const isSelected = selectedRole === r.role;
              return (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => setSelectedRole(r.role)}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 ${
                    isSelected
                      ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200"
                      : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                  }`}
                >
                  <span>{r.label}</span>
                  {r.isMaster ? (
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-purple-100 text-purple-800 font-bold flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" /> Master
                    </span>
                  ) : (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                        isSelected
                          ? "bg-blue-50 text-blue-700"
                          : "bg-slate-200/80 text-slate-600"
                      }`}
                    >
                      {r.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* View Mode Switcher: Feature Toggles vs Comparative Matrix */}
          <Tabs value={activeSubTab} onValueChange={setActiveSubTab} className="w-auto self-start lg:self-auto shrink-0">
            <TabsList className="bg-slate-100 p-1 rounded-xl border border-slate-200/70">
              <TabsTrigger
                value="toggles"
                className="gap-1.5 text-xs text-slate-600 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs font-semibold rounded-lg px-3 py-1.5 transition-all"
              >
                <Sliders className="w-3.5 h-3.5" />
                Feature Toggles
              </TabsTrigger>
              <TabsTrigger
                value="matrix"
                className="gap-1.5 text-xs text-slate-600 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs font-semibold rounded-lg px-3 py-1.5 transition-all"
              >
                <Table className="w-3.5 h-3.5" />
                Comparative Matrix
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Row 2: Selected Role Context Banner & Primary Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="flex items-center gap-2.5 text-xs text-slate-700 bg-slate-50 border border-slate-200/70 px-3.5 py-2 rounded-xl flex-1 min-w-0">
            <Info className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="truncate">
              <strong className="text-slate-900 font-semibold">{currentRoleMeta.label}:</strong> {currentRoleMeta.desc}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            {hasCurrentRoleChanges && (
              <>
                <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 rounded-md animate-pulse">
                  Unsaved edits
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDiscardCurrentRole}
                  className="text-xs gap-1.5 text-slate-600 border-slate-300"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Discard
                </Button>
              </>
            )}
            {!isMasterSelected && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleResetRole(selectedRole)}
                  isLoading={isSaving}
                  className="text-xs gap-1.5 text-slate-600 border-slate-300"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  Reset Defaults
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleSaveRole(selectedRole)}
                  isLoading={isSaving}
                  className="text-xs gap-1.5 shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Permissions
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Row 3 (Feature Toggles Only): Filter Search + Smart Presets */}
        {activeSubTab === "toggles" && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search feature module (e.g. shifts, workforce)..."
                className="pl-9 text-xs h-9 bg-slate-50/70 border-slate-200"
              />
            </div>

            {!isMasterSelected ? (
              <div className="flex items-center gap-1.5 text-xs self-end sm:self-auto">
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" /> Smart Presets:
                </span>
                <button
                  type="button"
                  onClick={() => handlePresetApply("default")}
                  className="px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
                >
                  BioCloud Defaults
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetApply("readonly")}
                  className="px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
                >
                  Auditor (Read-Only)
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetApply("full")}
                  className="px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors"
                >
                  Full Access
                </button>
              </div>
            ) : (
              <span className="text-xs font-medium text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200 flex items-center gap-1.5">
                <Lock className="w-3 h-3" /> Master superuser has permanent 100% full access
              </span>
            )}
          </div>
        )}
      </Card>

      {/* 2. Sub-View: Comparative Matrix Tab */}
      {activeSubTab === "matrix" ? (
        <Card className="p-6 bg-white border border-slate-200/90 rounded-2xl shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                All Roles Comparative Permission Matrix
              </h3>
              <p className="text-xs text-slate-500">
                Side-by-side view of all 5 organizational roles. Toggle any cell switch to update permissions live.
              </p>
            </div>
            {hasChanges && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md animate-pulse">
                  Unsaved changes in matrix
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDiscardAll}
                  className="text-xs gap-1.5 text-slate-600"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Discard
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSaveAllRoles}
                  isLoading={isSaving}
                  className="text-xs gap-1.5 shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Matrix
                </Button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold text-[11px] tracking-wider">
                  <th className="py-3.5 px-4 min-w-[260px]">Feature Module</th>
                  
                  {/* Company Admin */}
                  <th className="py-3.5 px-4 text-center bg-purple-50/50 min-w-[130px]">
                    <span className="font-bold text-purple-800 block text-xs">Company Admin</span>
                    <span className="text-[10px] text-purple-600 font-normal">Master Superuser</span>
                  </th>

                  {/* Branch Admin */}
                  <th className="py-3.5 px-4 text-center bg-emerald-50/50 min-w-[130px]">
                    <span className="font-bold text-emerald-800 block text-xs">Branch Admin</span>
                    <span className="text-[10px] text-emerald-600 font-normal">Branch Scoped</span>
                  </th>

                  {/* HR Admin */}
                  <th className="py-3.5 px-4 text-center bg-blue-50/50 min-w-[130px]">
                    <span className="font-bold text-blue-800 block text-xs">HR Admin</span>
                    <span className="text-[10px] text-blue-600 font-normal">Company Wide</span>
                  </th>

                  {/* Manager */}
                  <th className="py-3.5 px-4 text-center bg-amber-50/50 min-w-[130px]">
                    <span className="font-bold text-amber-800 block text-xs">Dept Manager</span>
                    <span className="text-[10px] text-amber-600 font-normal">Dept Scoped</span>
                  </th>

                  {/* Employee */}
                  <th className="py-3.5 px-4 text-center bg-slate-100/60 min-w-[130px]">
                    <span className="font-bold text-slate-800 block text-xs">Employee</span>
                    <span className="text-[10px] text-slate-500 font-normal">Self Service</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {FEATURE_DEFINITIONS.map((feat) => {
                  const FeatIcon = feat.icon;
                  return (
                    <tr key={feat.key} className="hover:bg-slate-50/70 transition-colors">
                      {/* Feature Label & Info */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                            <FeatIcon className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 block text-xs">
                              {feat.label}
                            </span>
                            <span className="text-[11px] text-slate-500 line-clamp-1">
                              {feat.description}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* 1. Company Admin (Permanent 100%) */}
                      <td className="py-3.5 px-4 text-center bg-purple-50/20">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-purple-100 text-purple-800 text-[11px] font-bold border border-purple-200">
                          <Check className="w-3 h-3 text-purple-700" />
                          Permanent
                        </span>
                      </td>

                      {/* 2. Branch Admin */}
                      <td className="py-3.5 px-4 text-center bg-emerald-50/20">
                        <div className="inline-flex items-center justify-center">
                          <Switch
                            checked={Boolean(permissionsState[Role.BRANCH_ADMIN]?.[feat.key])}
                            onCheckedChange={(val) => handleToggle(Role.BRANCH_ADMIN, feat.key, val)}
                          />
                        </div>
                      </td>

                      {/* 3. HR Admin */}
                      <td className="py-3.5 px-4 text-center bg-blue-50/20">
                        <div className="inline-flex items-center justify-center">
                          <Switch
                            checked={Boolean(permissionsState[Role.HR_ADMIN]?.[feat.key])}
                            onCheckedChange={(val) => handleToggle(Role.HR_ADMIN, feat.key, val)}
                          />
                        </div>
                      </td>

                      {/* 4. Manager */}
                      <td className="py-3.5 px-4 text-center bg-amber-50/20">
                        <div className="inline-flex items-center justify-center">
                          <Switch
                            checked={Boolean(permissionsState[Role.MANAGER]?.[feat.key])}
                            onCheckedChange={(val) => handleToggle(Role.MANAGER, feat.key, val)}
                          />
                        </div>
                      </td>

                      {/* 5. Employee */}
                      <td className="py-3.5 px-4 text-center bg-slate-50/40">
                        <div className="inline-flex items-center justify-center">
                          <Switch
                            checked={Boolean(permissionsState[Role.EMPLOYEE]?.[feat.key])}
                            onCheckedChange={(val) => handleToggle(Role.EMPLOYEE, feat.key, val)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 pt-2">
            <span className="flex items-center gap-1.5 text-blue-700">
              <Info className="w-3.5 h-3.5 shrink-0" />
              Switches in this matrix update permission levels directly across all roles. Click "Save Matrix" to commit.
            </span>
            {hasChanges && (
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDiscardAll}
                  className="text-xs gap-1.5 text-slate-600"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Discard Changes
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSaveAllRoles}
                  isLoading={isSaving}
                  className="text-xs gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Matrix Permissions
                </Button>
              </div>
            )}
          </div>
        </Card>
      ) : (
        /* 3. Sub-View: Granular Feature Toggles Grid */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredFeatures.map((feature) => {
            const isEnabled = isMasterSelected ? true : Boolean(currentConfig[feature.key]);
            const FeatIcon = feature.icon;
            const roleScope = feature.scopeNotes[selectedRole];

            return (
              <Card
                key={feature.key}
                className={`p-5 rounded-2xl border transition-all ${
                  isEnabled
                    ? "bg-white border-blue-200/90 shadow-xs ring-1 ring-blue-500/10"
                    : "bg-slate-50/60 border-slate-200 text-slate-500"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        isEnabled
                          ? isMasterSelected
                            ? "bg-purple-600 text-white shadow-xs"
                            : "bg-blue-600 text-white shadow-xs"
                          : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      <FeatIcon className="w-4.5 h-4.5" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-slate-900 text-sm leading-snug">
                          {feature.label}
                        </h4>
                        <span className="text-[10px] font-mono text-slate-400 font-semibold">
                          {feature.category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {feature.description}
                      </p>
                    </div>
                  </div>

                  {/* Radix UI Switch Primitive */}
                  <div className="shrink-0 flex flex-col items-end gap-1.5">
                    {isMasterSelected ? (
                      <div className="flex items-center gap-1 text-[11px] font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-md">
                        <Lock className="w-3 h-3 text-purple-600" />
                        Master
                      </div>
                    ) : (
                      <>
                        <Switch
                          id={`toggle-${feature.key}`}
                          checked={isEnabled}
                          onCheckedChange={(val) => handleToggle(selectedRole, feature.key, val)}
                        />
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            isEnabled ? "text-blue-600" : "text-slate-400"
                          }`}
                        >
                          {isEnabled ? "Enabled" : "Disabled"}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Impact & Scope Explanations */}
                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-slate-400 font-medium shrink-0">Impact:</span>
                    <span
                      className={`font-medium ${
                        isEnabled ? "text-emerald-700" : "text-slate-500 italic"
                      }`}
                    >
                      {isEnabled ? feature.enabledEffect : feature.disabledEffect}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-slate-400 font-medium shrink-0">Scope for {selectedRole}:</span>
                    <span className="font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                      {roleScope}
                    </span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* 4. Quiet Scoping Guarantee Footer */}
      <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 border border-slate-200/80 px-4 py-2.5 rounded-xl">
        <Info className="w-4 h-4 text-blue-600 shrink-0" />
        <span>
          <strong className="text-slate-800">Multi-Branch Scoping Guarantee:</strong> Branch Admins remain strictly partitioned to their assigned branch. Managers remain scoped to their department direct reports.
        </span>
      </div>
    </div>
  );
};
