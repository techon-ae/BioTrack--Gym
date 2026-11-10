import React, { useEffect, useState, useMemo } from "react";
import { useAuth } from "../hooks/useAuth";
import { usePermissions } from "../hooks/usePermissions";
import { authApi } from "../services/auth.service";
import { useUiStore } from "../../../stores/useUiStore";
import { Role } from "@biometric/shared";
import { Button, ConfirmDialog, toast } from "@biometric/ui";
import { Plus, UserPlus, Zap, Building, Search, Lock } from "lucide-react";

// Modular Subcomponents
import { DashboardHeader } from "../../dashboard/components/DashboardHeader";
import { DashboardSidebar } from "../../dashboard/components/DashboardSidebar";
import { OverviewView, type LivePunchItem } from "../../dashboard/components/OverviewView";
import { EmployeeDashboardView } from "../../dashboard/components/EmployeeDashboardView";
import { PunchesView } from "../../punches/components/PunchesView";
import { usePunches } from "../../punches/hooks/usePunches";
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
import { RulesView } from "../../rules/components/RulesView";
import { RequestsView } from "../../requests/components/RequestsView";
import { usePendingCounts } from "../../requests/hooks/useRequests";
import { DevicesView } from "../../devices/components/DevicesView";
import { DeviceFormModal } from "../../devices/components/DeviceFormModal";
import { DeviceSecretModal } from "../../devices/components/DeviceSecretModal";
import { DeleteDeviceModal } from "../../devices/components/DeleteDeviceModal";
import { useDevices } from "../../devices/hooks/useDevices";
import { useSidebarCounts } from "../../dashboard/hooks/useSidebarCounts";
import { MessagesView } from "../../messages/components/MessagesView";
import { MessageComposeModal } from "../../messages/components/MessageComposeModal";
import { MessageDetailModal } from "../../messages/components/MessageDetailModal";
import { useMessages } from "../../messages/hooks/useMessages";
import { useOrganization } from "../../organization/hooks/useOrganization";
import { useEmployees } from "../../employees/hooks/useEmployees";
import { useUsers } from "../../users/hooks/useUsers";
import { CreateUserModal } from "../../users/components/CreateUserModal";

/** Page titles for modules that only show the "planned" placeholder so far. */
const UPCOMING_PAGE_TITLES: Record<string, string> = {
  pins: "Biometric PINs",
  messages: "Broadcasts",
  daily: "Daily Attendance",
  breaks: "Break Policy",
};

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
    can,
    isTabPermitted,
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
    enabled: can("employees", "read"),
    branches: branchesList,
    departments: departmentsList,
    designations: designationsList,
    selectedBranch,
    searchQuery,
    onSelectBranch: setSelectedBranch,
    onSearchChange: setSearchQuery,
  });

  const users = useUsers({
    enabled: can("users", "read"),
    actorRole: role,
    actorBranchId: user?.branchId ?? null,
    branches: branchesList,
    employees: employees.employees,
    selectedBranch,
    activeBranch: activeBranchObj,
    searchQuery,
  });

  const devices = useDevices({
    enabled: can("devices", "read"),
    branchLock: deviceBranchLock,
    branches: branchesList,
    selectedBranch,
    activeBranchId: activeBranchObj?.id ?? null,
    searchQuery,
  });

  const navCounts = useSidebarCounts({
    activeBranchId: activeBranchObj?.id ?? null,
    branches: branchesList,
    departments: departmentsList,
    designations: designationsList,
    employees: employees.employees,
    groups: employees.groups,
    users: users.users,
    devices: devices.allDevices,
  });

  const canHandleRequests =
    role !== Role.EMPLOYEE &&
    (["manual_logs", "leave_requests", "overtime_requests", "training_requests"] as const).some((m) => can(m, "read"));
  const pendingRequestCounts = usePendingCounts(canHandleRequests);
  const pendingRequests = Object.values(pendingRequestCounts.data ?? {}).reduce((a, b) => a + b, 0);

  const canViewMessages = can("broadcasts", "read");
  const canSendMessages = can("broadcasts", "create");
  const canDeleteMessages = can("broadcasts", "delete");
  const messages = useMessages({ enabled: canViewMessages, searchQuery });

  const canViewAllPunches = can("punches", "read");
  const punchLog = usePunches({
    enabled: activeTab === "punches",
    mine: !canViewAllPunches,
    branchId: selectedBranch !== "ALL" ? (activeBranchObj?.id ?? null) : null,
  });

  // Live Simulated Punches
  const [punches, setPunches] = useState<LivePunchItem[]>([]);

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

  // Dashboard stats come from real data only (employee counts, the punch feed).
  const stats = useMemo(() => {
    const branchObj =
      selectedBranch !== "ALL"
        ? branchesList.find(
            (b) => b.name.toLowerCase() === selectedBranch.toLowerCase() || b.id === selectedBranch
          )
        : undefined;
    const totalEmployees = branchObj
      ? branchObj.employeeCount || 0
      : branchesList.reduce((acc, b) => acc + (b.employeeCount || 0), 0) ||
        employees.employees.length;
    const present = new Set(
      filteredPunches.filter((p) => p.type === "IN").map((p) => p.employeeCode)
    ).size;
    return {
      totalEmployees,
      present,
      punchCount: filteredPunches.length,
      branchLabel: branchObj?.name || (selectedBranch !== "ALL" ? selectedBranch : "all branches"),
    };
  }, [selectedBranch, branchesList, employees.employees.length, filteredPunches]);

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
    <div className="h-dvh overflow-hidden bg-slate-100/60 flex flex-col font-sans">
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
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <DashboardSidebar
          user={user}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={toggleSidebar}
          selectedBranch={selectedBranch}
          branchesCount={navCounts.branches}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          departmentsCount={navCounts.departments}
          designationsCount={navCounts.designations}
          employeesCount={navCounts.employees}
          groupsCount={navCounts.groups}
          usersCount={navCounts.users}
          devicesCount={navCounts.devices}
          pendingRequests={pendingRequests}
        />

        {/* 3. MAIN CONTENT VIEW */}
        <main className="flex-1 min-w-0 overflow-y-auto overscroll-contain p-6 lg:p-8 space-y-6">
          {!isSettingsTab && (
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                    {activeTab === "punches"
                      ? "Live Punches"
                      : activeTab === "branches"
                      ? "Branches"
                      : activeTab === "departments"
                      ? "Departments"
                      : activeTab === "designations"
                      ? "Designations"
                      : activeTab === "employees"
                      ? "Employees"
                      : activeTab === "groups"
                      ? "Employee Groups"
                      : activeTab === "devices"
                      ? "Devices"
                      : activeTab === "messages"
                      ? "Broadcasts"
                      : activeTab === "shifts" && role !== Role.EMPLOYEE
                      ? "Shifts & Working Hours"
                      : activeTab === "rules"
                      ? "Rules & Holidays"
                      : activeTab === "requests"
                      ? "Requests & Approvals"
                      : activeTab === "my-requests"
                      ? "My Requests"
                      : UPCOMING_PAGE_TITLES[activeTab]
                      ? UPCOMING_PAGE_TITLES[activeTab]
                      : role === Role.EMPLOYEE
                      ? "My Dashboard"
                      : "Dashboard"}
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
                    : activeTab === "messages"
                    ? "Show a text on device screens, to one person or to many."
                    : activeTab === "shifts" && role !== Role.EMPLOYEE
                    ? "Define working hours in three steps: breaks, then time tables, then shifts."
                    : activeTab === "rules"
                    ? "Set holidays, weekends, overtime, late and early rules, and warnings for your staff."
                    : activeTab === "requests"
                    ? "Missed punches, leave, overtime and training. Approve or reject what is pending, revoke an approval if needed."
                    : activeTab === "my-requests"
                    ? "Ask for a missed punch, leave, overtime or training, and follow what happens to it."
                    : activeTab === "punches"
                    ? "Continuous streaming feed of biometric clock-ins across all company terminal readers."
                    : UPCOMING_PAGE_TITLES[activeTab]
                    ? "This module is planned and not available yet."
                    : role === Role.EMPLOYEE
                    ? "Personal attendance summary, shift timetables and biometric punch activity."
                    : `Overview for ${stats.branchLabel}.`}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                {activeTab === "branches" && can("branches", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => org.openCreateBranch()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Branch
                  </Button>
                ) : activeTab === "departments" && can("departments", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => org.openCreateDept()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Department
                  </Button>
                ) : activeTab === "designations" && can("designations", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => org.openCreateDesig()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Designation
                  </Button>
                ) : activeTab === "employees" && can("employees", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => employees.openRegister()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Register Employee
                  </Button>
                ) : activeTab === "groups" && can("employee_groups", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => employees.openCreateGroup()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Group
                  </Button>
                ) : activeTab === "devices" && can("devices", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={devices.openCreate}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Device
                  </Button>
                ) : activeTab === "messages" && canSendMessages ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={messages.openCreate}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Message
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
                    {can("employees", "create") && (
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
                    userName={user?.name || user?.username}
                    devices={devices.devices}
                    onViewDevices={() => setActiveTab("devices")}
                    punches={filteredPunches}
                    canViewDevices={can("devices", "read")}
                    canCreateBranch={can("branches", "create")}
                    canCreateDept={can("departments", "create")}
                    canCreateDesig={can("designations", "create")}
                    onOpenCreateBranch={() => org.openCreateBranch()}
                    onOpenCreateDept={() => org.openCreateDept()}
                    onOpenCreateDesig={() => org.openCreateDesig()}
                    onViewAllPunches={() => setActiveTab("punches")}
                  />
                )
              )}

              {activeTab === "punches" && (
                <PunchesView
                  punches={punchLog.punches}
                  total={punchLog.total}
                  isLoading={punchLog.isLoading}
                  mine={!canViewAllPunches}
                  pagination={punchLog.pagination}
                  onBackToDashboard={() => setActiveTab("dashboard")}
                />
              )}

              {activeTab === "branches" && (
                <BranchesView
                  branches={org.filteredBranches}
                />
              )}

              {activeTab === "departments" && (
                <DepartmentsView
                  departments={org.filteredDepartments}
                />
              )}

              {activeTab === "designations" && (
                <DesignationsView
                  designations={org.filteredDesignations}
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
                  canUpdate={can("devices", "update")}
                  canDelete={can("devices", "delete")}
                  isLoading={devices.isLoading}
                  onEdit={devices.openEdit}
                  onDelete={devices.requestDelete}
                  onRotateSecret={devices.rotateSecret}
                />
              )}

              {activeTab === "shifts" && role !== Role.EMPLOYEE && <ShiftsView />}

              {activeTab === "rules" && (
                <RulesView
                  can={can}
                  userRole={role}
                  branch={activeBranchObj ? { id: activeBranchObj.id, name: activeBranchObj.name } : null}
                />
              )}

              {(activeTab === "requests" || activeTab === "my-requests") && (
                <RequestsView key={activeTab} can={can} mine={activeTab === "my-requests"} />
              )}

              {/* 1. SETTINGS & SECURITY HUB (AREA B & G) */}
              {(activeTab === "settings" ||
                activeTab === "users" ||
                activeTab === "permissions" ||
                activeTab === "audit" ||
                activeTab === "profile") && (
                <SettingsHubView
                  userRole={role}
                  can={can}
                  activeSubTab={
                    activeTab === "settings"
                      ? settingsSubTab
                      : (activeTab as SettingsSubTab)
                  }
                  onSubTabChange={(t) => handleTabChange(t === "overview" ? "settings" : t)}
                  users={users.filteredUsers}
                  onOpenCreateUser={() => users.openCreate()}
                  onToggleUserStatus={users.toggleStatus}
                  onOpenPage={handleTabChange}
                />
              )}

              {activeTab === "messages" && canViewMessages && (
                <MessagesView
                  messages={messages.messages}
                  summary={messages.summary}
                  pagination={messages.pagination}
                  isLoading={messages.isLoading}
                  canDelete={canDeleteMessages}
                  onView={messages.openDetail}
                  onDelete={messages.requestDelete}
                />
              )}

              {/* 2. UPCOMING MODULES FALLBACK (AREA C, D, E, F) */}
              {([
                "pins",
                "daily",
                "breaks",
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
      <DeviceSecretModal {...devices.secretModal} />

      <MessageComposeModal {...messages.composeModal} />

      <MessageDetailModal {...messages.detailModal} canRetry={canSendMessages} />

      <ConfirmDialog
        open={messages.deleteModal.open}
        onOpenChange={messages.deleteModal.onOpenChange}
        title="Delete Message"
        description="This removes the message and its delivery records. Devices that already received it may keep showing it until it expires."
        confirmLabel="Delete"
        isLoading={messages.deleteModal.isLoading}
        onConfirm={messages.deleteModal.onConfirm}
      />

      <CreateUserModal {...users.createModal} />
    </div>
  );
};
