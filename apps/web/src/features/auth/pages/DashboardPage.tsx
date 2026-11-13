import React, { useEffect, useState, useMemo } from "react";
import { useAuth } from "../hooks/useAuth";
import { canReadAny, REQUEST_MODULES, usePermissions } from "../hooks/usePermissions";
import { authApi } from "../services/auth.service";
import { useUiStore } from "../../../stores/useUiStore";
import { Role, STRUCTURE_LIST_READERS } from "@biometric/shared";
import { Button, Card, ConfirmDialog, EmptyState, PageHeader, toast } from "@biometric/ui";
import { Plus, UserPlus, Zap, Building, Search, Lock } from "lucide-react";
import { pageCopy } from "../../dashboard/page-copy";
import { FilterChip } from "../../dashboard/components/FilterChip";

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
import { AttendanceView } from "../../attendance/components/AttendanceView";
import { MyAttendanceView } from "../../attendance/components/MyAttendanceView";
import { PinsView } from "../../pins/components/PinsView";
import { AlertsView } from "../../alerts/components/AlertsView";
import { ReportsView } from "../../reports/components/ReportsView";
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
    writableBranchIds,
    employeePortal,
  } = usePermissions(user, activeTab);

  // Server state and dialogs live in feature hooks; the page only wires them together.
  const org = useOrganization({
    selectedBranch,
    searchQuery,
    // Also loaded as pickers for pages that need them (same rule as the API).
    canRead: {
      branches: STRUCTURE_LIST_READERS.branches.some((m) => can(m, "read")),
      departments: STRUCTURE_LIST_READERS.departments.some((m) => can(m, "read")),
      designations: STRUCTURE_LIST_READERS.designations.some((m) => can(m, "read")),
    },
  });
  const {
    branches: branchesList,
    departments: departmentsList,
    designations: designationsList,
    activeBranch: activeBranchObj,
  } = org;

  const employees = useEmployees({
    enabled: can("employees", "read"),
    groupsEnabled: can("employee_groups", "read"),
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
    writableBranchIds,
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

  const canHandleRequests = canReadAny(can, REQUEST_MODULES);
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

  const page = pageCopy(activeTab, {
    employeePortal,
    canReadPunches: canViewAllPunches,
    isManager: role === Role.MANAGER,
    branchLabel: stats.branchLabel,
  });

  // On a page that is not built yet, point to the closest page that already works.
  const canSeeOwnOrAllPunches = canViewAllPunches || Boolean(user?.employeeId);
  const placeholderLink =
    activeTab === "shifts" && canSeeOwnOrAllPunches
      ? { label: canViewAllPunches ? "See punches" : "See my punches", onClick: () => handleTabChange("punches") }
      : undefined;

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
            <PageHeader
              title={page.title}
              description={page.description}
              badges={
                <>
                  {selectedBranch !== "ALL" && (
                    <FilterChip
                      icon={Building}
                      label={`Branch: ${selectedBranch}`}
                      clearLabel="Show all branches"
                      onClear={() => setSelectedBranch("ALL")}
                    />
                  )}
                  {searchQuery.trim() && (
                    <FilterChip
                      icon={Search}
                      label={`Search: "${searchQuery.trim()}"`}
                      clearLabel="Clear search"
                      onClear={() => setSearchQuery("")}
                    />
                  )}
                </>
              }
              actions={
              isTabPermitted && (<>
                {activeTab === "branches" && can("branches", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => org.openCreateBranch()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add branch
                  </Button>
                ) : activeTab === "departments" && can("departments", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => org.openCreateDept()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add department
                  </Button>
                ) : activeTab === "designations" && can("designations", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => org.openCreateDesig()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add designation
                  </Button>
                ) : activeTab === "employees" && can("employees", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => employees.openRegister()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Register employee
                  </Button>
                ) : activeTab === "groups" && can("employee_groups", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => employees.openCreateGroup()}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add group
                  </Button>
                ) : activeTab === "devices" && can("devices", "create") ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={devices.openCreate}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add device
                  </Button>
                ) : activeTab === "messages" && canSendMessages ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={messages.openCreate}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New broadcast
                  </Button>
                ) : activeTab === "dashboard" && !employeePortal ? (
                  <>
                    {/* Demo helper: only in local development, never shown to real users. */}
                    {import.meta.env.DEV && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleSimulatePunch}
                        className="text-xs bg-white text-slate-700 shadow-xs flex items-center gap-1.5"
                      >
                        <Zap className="w-3.5 h-3.5 text-blue-600 fill-blue-600" />
                        Simulate punch
                      </Button>
                    )}
                    {can("employees", "create") && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => employees.openRegister()}
                        className="text-xs shadow-xs flex items-center gap-1.5"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Register employee
                      </Button>
                    )}
                  </>
                ) : null}
              </>)
              }
            />
          )}

          {/* VIEW ROUTING */}
          {!isTabPermitted ? (
            <Card className="mx-auto my-12 max-w-lg border border-slate-200 bg-white">
              <EmptyState
                icon={Lock}
                title={`You don't have access to ${page.title}`}
                description="Your role does not include this page. Ask your company admin if you need it."
                action={
                  <Button variant="outline" size="sm" onClick={() => handleTabChange("dashboard")} className="text-xs">
                    Go to dashboard
                  </Button>
                }
              />
            </Card>
          ) : (
            <>
              {activeTab === "dashboard" && (
                employeePortal ? (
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
                    canViewPunches={can("punches", "read") || Boolean(user?.employeeId)}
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
                <EmployeesView {...employees.employeesView} canUpdate={can("employees", "update")} />
              )}

              {activeTab === "groups" && (
                <EmployeeGroupsView
                  {...employees.groupsView}
                  canUpdate={can("employee_groups", "update")}
                  canDelete={can("employee_groups", "delete")}
                />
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

              {activeTab === "shifts" && !employeePortal && <ShiftsView can={can} branchId={activeBranchObj?.id ?? null} />}

              {activeTab === "daily" &&
                (employeePortal ? (
                  <MyAttendanceView />
                ) : (
                  <AttendanceView
                    can={can}
                    search={searchQuery}
                    branch={activeBranchObj ? { id: activeBranchObj.id, name: activeBranchObj.name } : null}
                  />
                ))}

              {/* Own days for staff linked to an employee record (the portal uses "daily"). */}
              {activeTab === "my-attendance" && user?.employeeId && <MyAttendanceView />}

              {activeTab === "alerts" && !employeePortal && can("policy_rules", "read") && (
                <AlertsView onOpenRules={() => handleTabChange("rules")} />
              )}

              {activeTab === "reports" && !employeePortal && can("reports", "read") && (
                <ReportsView
                  can={can}
                  search={searchQuery}
                  branch={activeBranchObj ? { id: activeBranchObj.id, name: activeBranchObj.name } : null}
                />
              )}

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

              {activeTab === "pins" && (
                <PinsView
                  can={can}
                  search={searchQuery}
                  branch={activeBranchObj ? { id: activeBranchObj.id, name: activeBranchObj.name } : null}
                />
              )}

              {/* 2. UPCOMING MODULES FALLBACK (AREA C, D, E, F) */}
              {activeTab === "shifts" && employeePortal && (
                <UpcomingModulePlaceholder
                  tabId={activeTab}
                  title={page.title}
                  employeePortal={employeePortal}
                  onNavigateHome={() => handleTabChange("dashboard")}
                  related={placeholderLink}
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
