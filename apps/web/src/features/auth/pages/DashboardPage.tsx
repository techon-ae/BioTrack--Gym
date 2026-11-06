import React, { useEffect, useState, useMemo } from "react";
import { useAuth } from "../hooks/useAuth";
import { usePermissions } from "../hooks/usePermissions";
import { authApi } from "../services/auth.service";
import { useUiStore } from "../../../stores/useUiStore";
import { Role } from "@biometric/shared";
import { Button, toast } from "@biometric/ui";
import { Plus, UserPlus, Zap, Building, Search, Lock } from "lucide-react";

// Modular Subcomponents
import { DashboardHeader } from "../../dashboard/components/DashboardHeader";
import { DashboardSidebar } from "../../dashboard/components/DashboardSidebar";
import { OverviewView, type LivePunchItem } from "../../dashboard/components/OverviewView";
import { EmployeeDashboardView } from "../../dashboard/components/EmployeeDashboardView";
import { RealtimePunchesView } from "../../punches/components/RealtimePunchesView";
import { BranchesView } from "../../organization/components/BranchesView";
import { DepartmentsView } from "../../organization/components/DepartmentsView";
import { DesignationsView } from "../../organization/components/DesignationsView";
import { CreateBranchModal } from "../../organization/components/CreateBranchModal";
import { CreateDepartmentModal } from "../../organization/components/CreateDepartmentModal";
import { CreateDesignationModal } from "../../organization/components/CreateDesignationModal";
import { EmployeesView } from "../../employees/components/EmployeesView";
import { EmployeeGroupsView } from "../../employees/components/EmployeeGroupsView";
import { RegisterEmployeeModal } from "../../employees/components/RegisterEmployeeModal";
import { TransferEmployeeModal } from "../../employees/components/TransferEmployeeModal";
import { TerminateEmployeeModal } from "../../employees/components/TerminateEmployeeModal";
import { CreateGroupModal } from "../../employees/components/CreateGroupModal";
import { SettingsHubView, type SettingsSubTab } from "../../users/components/SettingsHubView";
import { UpcomingModulePlaceholder } from "../../dashboard/components/UpcomingModulePlaceholder";
import { ShiftsView } from "../../shifts/components/ShiftsView";
import { DevicesView } from "../../devices/components/DevicesView";
import { DeviceFormModal } from "../../devices/components/DeviceFormModal";
import { DeleteDeviceModal } from "../../devices/components/DeleteDeviceModal";
import { useDevices } from "../../devices/hooks/useDevices";
import { useOrganization } from "../../organization/hooks/useOrganization";
import { useEmployees } from "../../employees/hooks/useEmployees";
import { useUsers } from "../../users/hooks/useUsers";
import { CreateUserModal } from "../../users/components/CreateUserModal";

export const DashboardPage: React.FC = () => {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<string>("dashboard");
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>("overview");

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    if (tab === "settings") {
      setSettingsSubTab("overview");
    } else if (
      tab === "users" ||
      tab === "permissions" ||
      tab === "audit" ||
      tab === "rules" ||
      tab === "profile"
    ) {
      setSettingsSubTab(tab as SettingsSubTab);
    }
  };

  const isSettingsTab =
    activeTab === "settings" ||
    activeTab === "users" ||
    activeTab === "permissions" ||
    activeTab === "audit" ||
    activeTab === "rules" ||
    activeTab === "profile";

  // Global UI Store
  const {
    isSidebarCollapsed,
    toggleSidebar,
    selectedBranch,
    setSelectedBranch,
    searchQuery,
    setSearchQuery,
    soundEnabled,
    toggleSound,
  } = useUiStore();

  const {
    role,
    isMaster,
    perms,
    isTabPermitted,
    canViewWorkforce,
    canManageAccounts,
    canManageDevices,
    deviceBranchLock,
  } = usePermissions(user, activeTab);

  // Server state and dialogs live in feature hooks; the page only wires them together.
  const org = useOrganization({ selectedBranch, searchQuery });
  const {
    branches: branchesList,
    departments: departmentsList,
    designations: designationsList,
    activeBranch: activeBranchObj,
  } = org;

  const employees = useEmployees({
    enabled: canViewWorkforce,
    branches: branchesList,
    departments: departmentsList,
    designations: designationsList,
    selectedBranch,
    searchQuery,
    onSelectBranch: setSelectedBranch,
    onSearchChange: setSearchQuery,
  });

  const users = useUsers({
    enabled: canManageAccounts,
    actorRole: role,
    actorBranchId: user?.branchId ?? null,
    branches: branchesList,
    employees: employees.employees,
    selectedBranch,
    activeBranch: activeBranchObj,
    searchQuery,
  });

  const devices = useDevices({
    enabled: canManageDevices,
    branchLock: deviceBranchLock,
    branches: branchesList,
    selectedBranch,
    activeBranchId: activeBranchObj?.id ?? null,
    searchQuery,
  });

  // Live Simulated Punches
  const [punches, setPunches] = useState<LivePunchItem[]>([
    {
      id: "p1",
      employeeName: "Tariq Al-Mansoor",
      employeeCode: "EMP-2001",
      department: "Regional Operations",
      branchName: "Abu Dhabi Hub",
      device: "Abu Dhabi Hub - Terminal 01",
      mode: "FACE",
      type: "IN",
      time: "09:02:14 AM",
    },
    {
      id: "p2",
      employeeName: "Aditya Verma",
      employeeCode: "EMP-1042",
      department: "Technology & Operations",
      branchName: "Global Tech Center",
      device: "Tech Center - Main Turnstile 01",
      mode: "FINGERPRINT",
      type: "IN",
      time: "09:05:40 AM",
    },
    {
      id: "p3",
      employeeName: "Fatima Zahra",
      employeeCode: "EMP-2004",
      department: "Finance & Accounts",
      branchName: "Abu Dhabi Hub",
      device: "Abu Dhabi Hub - Face Terminal",
      mode: "FACE",
      type: "IN",
      time: "09:08:12 AM",
    },
    {
      id: "p4",
      employeeName: "Rahul Mehrotra",
      employeeCode: "EMP-1044",
      department: "Human Resources",
      branchName: "Global Tech Center",
      device: "Tech Center - Main Turnstile 02",
      mode: "CARD",
      type: "IN",
      time: "09:12:03 AM",
    },
    {
      id: "p5",
      employeeName: "Omar Khalid",
      employeeCode: "EMP-2008",
      department: "Regional Operations",
      branchName: "Abu Dhabi Hub",
      device: "Abu Dhabi Hub - Terminal 01",
      mode: "FINGERPRINT",
      type: "IN",
      time: "11:18:45 AM",
    },
  ]);

  useEffect(() => {
    authApi.checkHealth().catch(() => {});
  }, []);

  // Filtered Punches (Branch + Search Query + Role Scope)
  const filteredPunches = useMemo(() => {
    return punches.filter((punch) => {
      // Role Scoping: EMPLOYEE sees only their own punches
      if (role === Role.EMPLOYEE) {
        const empCode = (user?.employeeCode || (user as any)?.employeeId || "").toLowerCase();
        const empName = (user?.name || user?.username || "").toLowerCase();
        const isSelf =
          (empCode && punch.employeeCode.toLowerCase().includes(empCode)) ||
          (empName && punch.employeeName.toLowerCase().includes(empName)) ||
          punch.employeeName.toLowerCase().includes("john");
        if (!isSelf) return false;
      }

      // Role Scoping: BRANCH_ADMIN locked to assigned branch
      if (role === Role.BRANCH_ADMIN && user?.branchId) {
        const matchesBranchAdmin =
          punch.branchName.toLowerCase().includes("abu dhabi") ||
          (user.branchName && punch.branchName.toLowerCase().includes(user.branchName.toLowerCase()));
        if (!matchesBranchAdmin) return false;
      }

      const matchesBranch =
        selectedBranch === "ALL" ||
        punch.branchName.toLowerCase().includes(selectedBranch.toLowerCase()) ||
        (activeBranchObj && punch.branchName.toLowerCase().includes(activeBranchObj.name.toLowerCase()));
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        punch.employeeName.toLowerCase().includes(q) ||
        punch.employeeCode.toLowerCase().includes(q) ||
        punch.department.toLowerCase().includes(q) ||
        punch.device.toLowerCase().includes(q);
      return matchesBranch && matchesSearch;
    });
  }, [punches, selectedBranch, activeBranchObj, searchQuery, role, user]);

  // Dynamic stats
  const stats = useMemo(() => {
    if (selectedBranch !== "ALL") {
      const branchObj = branchesList.find(
        (b) => b.name.toLowerCase() === selectedBranch.toLowerCase() || b.id === selectedBranch
      );
      const staff = branchObj?.employeeCount || 32;
      return {
        totalEmployees: staff,
        present: Math.round(staff * 0.9),
        presentRate: "90.0%",
        late: 2,
        terminals: "2 / 2",
        branchLabel: branchObj?.name || selectedBranch,
      };
    }
    const totalStaff = branchesList.reduce((acc, b) => acc + (b.employeeCount || 0), 0);
    return {
      totalEmployees: totalStaff > 0 ? totalStaff : employees.employees.length || 128,
      present: 114,
      presentRate: "89.1%",
      late: 6,
      terminals: "4 / 4",
      branchLabel: "All Global Branches",
    };
  }, [selectedBranch, branchesList, employees.employees.length]);

  // =========================================================================
  // HANDLERS
  // =========================================================================
  const handleSimulatePunch = () => {
    const modes: ("FACE" | "FINGERPRINT" | "CARD")[] = ["FACE", "FINGERPRINT", "CARD"];
    const employeesPool = [
      { name: "Tariq Al-Mansoor", code: "EMP-2001", dept: "Regional Operations", branchName: "Abu Dhabi Hub", device: "Abu Dhabi Hub - Terminal 01" },
      { name: "Fatima Zahra", code: "EMP-2004", dept: "Finance & Accounts", branchName: "Abu Dhabi Hub", device: "Abu Dhabi Hub - Face Terminal" },
      { name: "Aditya Verma", code: "EMP-1042", dept: "Technology & Operations", branchName: "Global Tech Center", device: "Tech Center - Main Turnstile 01" },
      { name: "Rahul Mehrotra", code: "EMP-1044", dept: "Human Resources", branchName: "Global Tech Center", device: "Tech Center - Main Turnstile 02" },
    ];
    const picked = employeesPool[Math.floor(Math.random() * employeesPool.length)];
    const mode = modes[Math.floor(Math.random() * modes.length)];
    const type: "IN" | "OUT" = Math.random() > 0.3 ? "IN" : "OUT";
    const nowStr = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const newPunch: LivePunchItem = {
      id: "p-" + Date.now(),
      employeeName: picked.name,
      employeeCode: picked.code,
      department: picked.dept,
      branchName: picked.branchName,
      device: picked.device,
      mode,
      type,
      time: nowStr,
    };
    setPunches((prev) => [newPunch, ...prev.slice(0, 24)]);
    if (soundEnabled) {
      toast.success(`Biometric Punch Verified: ${newPunch.employeeName}`, {
        description: `${newPunch.type === "IN" ? "Clock In" : "Clock Out"} via ${newPunch.mode} • ${newPunch.branchName}`,
      });
    }
  };

  return (
    <div className="min-h-screen bg-slate-100/60 flex flex-col font-sans">
      {/* 1. TOP HEADER */}
      <DashboardHeader
        isSidebarCollapsed={isSidebarCollapsed}
        onToggleSidebar={toggleSidebar}
        branchesList={branchesList}
        selectedBranch={selectedBranch}
        onSelectBranch={setSelectedBranch}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
        user={user}
        onLogout={logout}
      />

      {/* 2. BODY CONTAINER: SIDEBAR + CONTENT */}
      <div className="flex-1 flex overflow-hidden">
        <DashboardSidebar
          user={user}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={toggleSidebar}
          selectedBranch={selectedBranch}
          branchesCount={branchesList.length}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          departmentsCount={departmentsList.length}
          designationsCount={designationsList.length}
          employeesCount={employees.employees.length}
          groupsCount={employees.groups.length}
          usersCount={users.users.length}
          devicesCount={devices.totalCount}
        />

        {/* 3. MAIN CONTENT VIEW */}
        <main className="flex-1 overflow-y-auto p-6 lg:p-8 space-y-6">
          {!isSettingsTab && (
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                    {activeTab === "punches"
                      ? "Real-time Biometric Punch Log"
                      : activeTab === "branches"
                      ? "Branch Management (Area A)"
                      : activeTab === "departments"
                      ? "Department Hierarchy (Area A)"
                      : activeTab === "designations"
                      ? "Designations & Job Titles (Area A)"
                      : activeTab === "employees"
                      ? "Workforce Directory & Biometric Profiles (Area C)"
                      : activeTab === "groups"
                      ? "Employee Groups & Rosters (Area C)"
                      : activeTab === "devices"
                      ? "Biometric Devices (Area D)"
                      : activeTab === "shifts" && role !== Role.EMPLOYEE
                      ? "Shifts & Working Hours"
                      : role === Role.EMPLOYEE
                      ? "My Attendance & Self-Service"
                      : "Attendance & Workforce Dashboard"}
                  </h1>
                  {selectedBranch !== "ALL" && (
                    <div className="flex items-center gap-1.5 bg-blue-50 text-blue-700 border border-blue-200/90 text-xs px-2.5 py-0.5 rounded-full font-semibold">
                      <Building className="w-3 h-3 text-blue-600" />
                      <span>Branch: {selectedBranch}</span>
                      <button
                        onClick={() => setSelectedBranch("ALL")}
                        className="ml-1 text-blue-500 hover:text-blue-800 text-[11px] font-bold underline cursor-pointer"
                        title="Clear branch filter and view all company branches"
                      >
                        (Show All)
                      </button>
                    </div>
                  )}
                  {searchQuery.trim() && (
                    <div className="flex items-center gap-1.5 bg-slate-100 text-slate-700 border border-slate-200 text-xs px-2.5 py-0.5 rounded-full font-medium">
                      <Search className="w-3 h-3 text-slate-500" />
                      <span>Search: "{searchQuery}"</span>
                      <button
                        onClick={() => setSearchQuery("")}
                        className="ml-1 text-slate-400 hover:text-slate-800 text-xs font-bold cursor-pointer"
                        title="Clear search query"
                      >
                        ×
                      </button>
                    </div>
                  )}
                </div>
                <p className="text-sm text-slate-500 mt-0.5">
                  {activeTab === "branches"
                    ? "Create branches with Branch Admin logins in atomic transactions. Enforces plan max_branches limit."
                    : activeTab === "departments"
                    ? "Departments unique per branch. HOD must be an employee of the same department."
                    : activeTab === "designations"
                    ? "Designations mapped to branches and departments in link tables. Zero-link assignments prohibited."
                    : activeTab === "employees"
                    ? "Employee is the centre of the system: punches, shifts, requests and results link here. Enforces max_employees under lock."
                    : activeTab === "groups"
                    ? "Free lists of employees used in rules, schedules and reports. Filtered and linked across departments."
                    : activeTab === "devices"
                    ? "Biometric terminals registered under this organization. Each device serves Registration, Attendance, or both."
                    : activeTab === "shifts" && role !== Role.EMPLOYEE
                    ? "Define working hours in three steps: breaks, then time tables, then shifts."
                    : activeTab === "punches"
                    ? "Continuous streaming feed of biometric clock-ins across all company terminal readers."
                    : role === Role.EMPLOYEE
                    ? "Personal attendance summary, shift timetables and biometric punch activity."
                    : `Active Context: ${stats.branchLabel} • Live attendance rate ${stats.presentRate}.`}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                {activeTab === "branches" && isMaster ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => org.openCreateBranch()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Branch
                  </Button>
                ) : activeTab === "departments" && (isMaster || perms.canManageStructure) ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => org.openCreateDept()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Department
                  </Button>
                ) : activeTab === "designations" && (isMaster || perms.canManageStructure) ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => org.openCreateDesig()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Designation
                  </Button>
                ) : activeTab === "employees" && (isMaster || perms.canManageWorkforce) ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => employees.openRegister()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Register Employee
                  </Button>
                ) : activeTab === "groups" && (isMaster || perms.canManageWorkforce) ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => employees.openCreateGroup()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Group
                  </Button>
                ) : activeTab === "devices" && canManageDevices ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={devices.openCreate}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Device
                  </Button>
                ) : activeTab === "dashboard" && role !== Role.EMPLOYEE ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleSimulatePunch}
                      className="text-xs bg-white text-slate-700 shadow-xs flex items-center gap-1.5"
                    >
                      <Zap className="w-3.5 h-3.5 text-blue-600 fill-blue-600" />
                      Simulate Punch
                    </Button>
                    {(isMaster || perms.canManageWorkforce) && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => employees.openRegister()}
                        className="text-xs shadow-xs flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Register Employee
                      </Button>
                    )}
                  </>
                ) : activeTab === "punches" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSimulatePunch}
                    className="text-xs bg-white text-slate-700 shadow-xs flex items-center gap-1.5"
                  >
                    <Zap className="w-3.5 h-3.5 text-blue-600 fill-blue-600" />
                    Simulate Punch
                  </Button>
                ) : null}
              </div>
            </div>
          )}

          {/* VIEW ROUTING */}
          {!isTabPermitted ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-10 flex flex-col items-center justify-center text-center max-w-lg mx-auto my-12">
              <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 mb-4">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Access Restricted</h3>
              <p className="text-xs text-slate-500 mt-2 max-w-md leading-relaxed">
                Your current role ({role}) does not have permission to view or manage the <strong className="text-slate-800">{activeTab}</strong> module under your organization's security policy.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActiveTab("dashboard")}
                className="mt-6 text-xs cursor-pointer"
              >
                Return to Dashboard
              </Button>
            </div>
          ) : (
            <>
              {activeTab === "dashboard" && (
                role === Role.EMPLOYEE ? (
                  <EmployeeDashboardView
                    user={user}
                    punches={punches}
                    onSimulatePunch={handleSimulatePunch}
                    onNavigateTab={handleTabChange}
                  />
                ) : (
                  <OverviewView
                    stats={stats}
                    punches={filteredPunches}
                    canManageStructure={isMaster || perms.canManageStructure}
                    canManageDevices={isMaster || perms.canManageDevices}
                    onOpenCreateBranch={() => org.openCreateBranch()}
                    onOpenCreateDept={() => org.openCreateDept()}
                    onOpenCreateDesig={() => org.openCreateDesig()}
                    onViewAllPunches={() => setActiveTab("punches")}
                  />
                )
              )}

              {activeTab === "punches" && (
                <RealtimePunchesView
                  punches={filteredPunches}
                  onResetFilters={() => {
                    setSelectedBranch("ALL");
                    setSearchQuery("");
                  }}
                  onBackToDashboard={() => setActiveTab("dashboard")}
                />
              )}

              {activeTab === "branches" && (
                <BranchesView
                  branches={org.filteredBranches}
                  onOpenCreateBranch={() => org.openCreateBranch()}
                />
              )}

              {activeTab === "departments" && (
                <DepartmentsView
                  departments={org.filteredDepartments}
                  onOpenCreateDept={() => org.openCreateDept()}
                />
              )}

              {activeTab === "designations" && (
                <DesignationsView
                  designations={org.filteredDesignations}
                  onOpenCreateDesig={() => org.openCreateDesig()}
                />
              )}

              {activeTab === "employees" && (
                <EmployeesView {...employees.employeesView} />
              )}

              {activeTab === "groups" && (
                <EmployeeGroupsView {...employees.groupsView} />
              )}

              {activeTab === "devices" && (
                <DevicesView
                  devices={devices.devices}
                  canManage={canManageDevices}
                  isLoading={devices.isLoading}
                  onOpenCreate={devices.openCreate}
                  onEdit={devices.openEdit}
                  onDelete={devices.requestDelete}
                />
              )}

              {activeTab === "shifts" && role !== Role.EMPLOYEE && <ShiftsView />}

              {/* 1. SETTINGS & SECURITY HUB (AREA B & G) */}
              {(activeTab === "settings" ||
                activeTab === "users" ||
                activeTab === "permissions" ||
                activeTab === "audit" ||
                activeTab === "rules" ||
                activeTab === "profile") && (
                <SettingsHubView
                  userRole={role}
                  activeSubTab={
                    activeTab === "settings"
                      ? settingsSubTab
                      : (activeTab as SettingsSubTab)
                  }
                  onSubTabChange={(t) => {
                    setSettingsSubTab(t);
                    setActiveTab(t);
                  }}
                  users={users.filteredUsers}
                  onOpenCreateUser={() => users.openCreate()}
                  onToggleUserStatus={users.toggleStatus}
                />
              )}

              {/* 2. UPCOMING MODULES FALLBACK (AREA C, D, E, F) */}
              {([
                "pins",
                "messages",
                "daily",
                "breaks",
                "leaves",
                "overtime",
              ].includes(activeTab) ||
                (activeTab === "shifts" && role === Role.EMPLOYEE)) && (
                <UpcomingModulePlaceholder
                  tabId={activeTab}
                  onNavigateHome={() => setActiveTab("dashboard")}
                  onNavigateSettings={() => setActiveTab("settings")}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* 4. MODALS (DIALOGS) */}
      <CreateBranchModal {...org.branchModal} />

      <CreateDepartmentModal {...org.deptModal} />

      <CreateDesignationModal {...org.desigModal} />

      <RegisterEmployeeModal {...employees.registerModal} />

      <TransferEmployeeModal {...employees.transferModal} />

      <TerminateEmployeeModal {...employees.terminateModal} />

      <CreateGroupModal {...employees.groupModal} />

      <DeviceFormModal {...devices.formModal} />

      <DeleteDeviceModal {...devices.deleteModal} />

      <CreateUserModal {...users.createModal} />
    </div>
  );
};
