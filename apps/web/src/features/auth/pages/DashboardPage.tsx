import React, { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { canReadAny, REQUEST_MODULES, usePermissions } from "../hooks/usePermissions";
import { authApi } from "../services/auth.service";
import { useUiStore } from "../../../stores/useUiStore";
import { REPORT_GROUPS, RequestType, Role, STRUCTURE_LIST_READERS, reportDefinition, type ReportKind } from "@biometric/shared";
import { Button, Card, ConfirmDialog, EmptyState, PageHeader } from "@biometric/ui";
import { Plus, UserPlus, Building, Search, Lock } from "lucide-react";
import { pageCopy } from "../../dashboard/page-copy";
import { FilterChip } from "../../dashboard/components/FilterChip";

// Modular Subcomponents
import { AppTopBar } from "../../dashboard/components/AppTopBar";
import { FALLBACK_META, PAGE_META } from "../../dashboard/page-meta";
import { DashboardSidebar } from "../../dashboard/components/DashboardSidebar";
import { OverviewView } from "../../dashboard/components/OverviewView";
import { toLivePunch } from "../../dashboard/lib/live-punch";
import { useTodayPunches } from "../../punches/hooks/useTodayPunches";
import { useTodayAttendance } from "../../attendance/hooks/useTodayAttendance";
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
import { EditEmployeeModal } from "../../employees/components/EditEmployeeModal";
import { DeleteEmployeeModal } from "../../employees/components/DeleteEmployeeModal";
import { TerminateEmployeeModal } from "../../employees/components/TerminateEmployeeModal";
import { CreateGroupModal } from "../../employees/components/CreateGroupModal";
import { SettingsHubView, type SettingsSubTab } from "../../users/components/SettingsHubView";
import { ShiftsView } from "../../shifts/components/ShiftsView";
import { WorkbenchView } from "../../dashboard/components/WorkbenchView";
import { MyShiftsView } from "../../shifts/components/MyShiftsView";
import { RulesView } from "../../rules/components/RulesView";
import { HolidaysView } from "../../rules/components/HolidaysView";
import { EmployeeLeaveView } from "../../requests/components/EmployeeLeaveView";
import { AttendanceView } from "../../attendance/components/AttendanceView";
import { MyAttendanceView } from "../../attendance/components/MyAttendanceView";
import { AlertsView } from "../../alerts/components/AlertsView";
import { ReportsView } from "../../reports/components/ReportsView";
import { RequestsView } from "../../requests/components/RequestsView";
import { RequestTypeView } from "../../requests/components/RequestTypeView";
import { usePendingCounts } from "../../requests/hooks/useRequests";
import { NotificationsButton } from "../../requests/components/NotificationsButton";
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


/** Every page id that has its own URL (/<id>). Anything else goes back to the dashboard. */
const PAGE_IDS = new Set([
  "dashboard", "workbench", "punches", "branches", "departments", "designations", "employees", "groups",
  "devices", "messages", "shifts", "daily", "my-attendance", "leave", "holidays", "rules", "alerts", "reports",
  "requests", "manual-logs", "overtime", "training", "my-requests", "settings", "users", "permissions", "audit", "display",
]);

export const DashboardPage: React.FC = () => {
  const { user, logout } = useAuth();
  // The page is chosen by the URL (/employees, /devices, ...), so every page has its own link,
  // and the browser back/forward buttons and a refresh keep you where you were.
  const navigate = useNavigate();
  const { tab: routeTab, sub: routeSub } = useParams<{ tab: string; sub?: string }>();
  const activeTab = routeTab ?? "dashboard";
  const setActiveTab = (tab: string) => navigate(`/${tab}`);

  const isSettingsTab =
    activeTab === "settings" ||
    activeTab === "users" ||
    activeTab === "permissions" ||
    activeTab === "audit" ||
    activeTab === "display";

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

  // A page filter belongs to the page it was typed for: opening another page clears it.
  const handleTabChange = (tab: string) => {
    setSearchQuery("");
    setActiveTab(tab);
  };
  /** A search result: open its page, narrowed to the picked person, device or text. */
  const openFromSearch = (to: string, filter: string) => {
    setSearchQuery(filter);
    setActiveTab(to);
  };

  const {
    role,
    can,
    isTabPermitted,
    writableBranchIds,
    employeePortal,
  } = usePermissions(user, activeTab);

  // Reports has its own menu next to the table, so the main sidebar slims down there and comes back after.
  const slimmedForReports = useRef(false);
  useEffect(() => {
    const { isSidebarCollapsed: collapsed, setSidebarCollapsed } = useUiStore.getState();
    if (activeTab === "reports" && !collapsed) {
      slimmedForReports.current = true;
      setSidebarCollapsed(true);
    } else if (activeTab !== "reports" && slimmedForReports.current) {
      slimmedForReports.current = false;
      setSidebarCollapsed(false);
    }
  }, [activeTab]);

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
    actorCan: can,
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
  const canAddPunch = canViewAllPunches && can("manual_logs", "create") && can("manual_logs", "update");
  const [addPunchOpen, setAddPunchOpen] = useState(false);
  const punchLog = usePunches({
    enabled: activeTab === "punches",
    mine: !canViewAllPunches,
    branchId: selectedBranch !== "ALL" ? (activeBranchObj?.id ?? null) : null,
  });

  // Today's real punches for the dashboard (live: refetched the moment a terminal sends one).
  const today = useTodayPunches({
    enabled: activeTab === "dashboard" && !employeePortal && can("punches", "read"),
    branchId: selectedBranch !== "ALL" ? (activeBranchObj?.id ?? null) : null,
  });
  const livePunches = useMemo(() => today.recent.map(toLivePunch), [today.recent]);
  // "Present" comes from the attendance rules: someone who punched in and left early is not present.
  const todayAttendance = useTodayAttendance({
    enabled: activeTab === "dashboard" && !employeePortal && can("daily_attendance", "read"),
    branchId: selectedBranch !== "ALL" ? (activeBranchObj?.id ?? null) : null,
  });

  useEffect(() => {
    authApi.checkHealth().catch(() => {});
  }, []);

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
    return {
      totalEmployees,
      present: today.presentCount,
      attendance: todayAttendance,
      punchCount: today.punchCount,
      branchLabel: branchObj?.name || (selectedBranch !== "ALL" ? selectedBranch : "all branches"),
    };
  }, [selectedBranch, branchesList, employees.employees.length, today.presentCount, today.punchCount, todayAttendance]);

  const basePage = pageCopy(activeTab, {
    employeePortal,
    canReadPunches: canViewAllPunches,
    isManager: role === Role.MANAGER,
    branchLabel: stats.branchLabel,
  });
  // An opened report names itself in the page header instead of the generic "Reports".
  const openedReport = activeTab === "reports" && routeSub ? reportDefinition(routeSub as ReportKind) : undefined;
  const page = openedReport ? { title: openedReport.label, description: openedReport.description } : basePage;

  // =========================================================================
  // HANDLERS
  // =========================================================================
  if (!PAGE_IDS.has(activeTab)) return <Navigate to="/dashboard" replace />;

  const meta = PAGE_META[activeTab] ?? FALLBACK_META;
  const crumbs = openedReport
    ? [
        { label: "Reports", onClick: () => navigate("/reports") },
        { label: REPORT_GROUPS.find((g) => g.key === openedReport.group)?.label ?? "", onClick: () => navigate(`/reports/${openedReport.group}`) },
        { label: openedReport.label },
      ]
    : [{ label: meta.section }, ...(page.title !== meta.section ? [{ label: page.title }] : [])];
  // The page's main action sits in the top bar, beside the breadcrumb.
  const pageActions = !isSettingsTab ? (
      isTabPermitted && (<>
        {activeTab === "branches" && can("branches", "create") ? (
          <Button
            variant="primary"
            onClick={() => org.openCreateBranch()}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add branch
          </Button>
        ) : activeTab === "departments" && can("departments", "create") ? (
          <Button
            variant="primary"
            onClick={() => org.openCreateDept()}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add department
          </Button>
        ) : activeTab === "designations" && can("designations", "create") ? (
          <Button
            variant="primary"
            onClick={() => org.openCreateDesig()}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add designation
          </Button>
        ) : activeTab === "employees" && can("employees", "create") ? (
          <Button
            variant="primary"
            onClick={() => employees.openRegister()}
            className="gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Register employee
          </Button>
        ) : activeTab === "groups" && can("employee_groups", "create") ? (
          <Button
            variant="primary"
            onClick={() => employees.openCreateGroup()}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add group
          </Button>
        ) : activeTab === "devices" && can("devices", "create") ? (
          <Button
            variant="primary"
            onClick={devices.openCreate}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add device
          </Button>
        ) : activeTab === "messages" && canSendMessages ? (
          <Button
            variant="primary"
            onClick={messages.openCreate}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            New broadcast
          </Button>
        ) : activeTab === "punches" && canAddPunch ? (
          <Button variant="primary" onClick={() => setAddPunchOpen(true)} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            Add punch
          </Button>
        ) : activeTab === "dashboard" && !employeePortal ? (
          <>
            {can("employees", "create") && (
              <Button
                variant="primary"
                onClick={() => employees.openRegister()}
                className="gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Register employee
              </Button>
            )}
          </>
        ) : null}
      </>)
  ) : undefined;


  return (
    <div className="h-dvh overflow-hidden bg-page bg-gradient-to-br from-[#e6e9ee] via-[#dfe3e8] to-[#d8dde4] flex font-sans">
      {/* 1. SIDEBAR */}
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
          pendingByType={pendingRequestCounts.data}
          branchesList={branchesList}
          onSelectBranch={setSelectedBranch}
          onLogout={logout}
        />

      {/* 2. CONTENT: one white panel on the grey page */}
      <div className="flex-1 min-w-0 p-3 lg:p-4">
        <div className="h-full flex flex-col overflow-hidden rounded-[32px] border border-white/70 bg-panel shadow-float">
          <AppTopBar
            crumbs={crumbs}
            onHome={() => handleTabChange("dashboard")}
            search={employeePortal ? undefined : { can, activeTab, pageTitle: page.title, devices: devices.allDevices, onOpen: openFromSearch }}
            soundEnabled={soundEnabled}
            onToggleSound={toggleSound}
            notifications={
              !employeePortal && canHandleRequests ? <NotificationsButton count={pendingRequests} can={can} onOpenPage={handleTabChange} /> : undefined
            }
            actions={pageActions}
          />

          <main className="flex-1 min-w-0 overflow-y-auto overscroll-contain px-6 pb-6 pt-2 lg:px-8 lg:pb-8 lg:pt-2 space-y-5">
              {/* No title block on the dashboard (its greeting says what it shows) or the Workbench (its headings do). */}
              {!isSettingsTab && activeTab !== "dashboard" && activeTab !== "workbench" && (
                <PageHeader
                  icon={meta.icon}
                  title={page.title}
                  description={page.description}
                  onBack={openedReport ? () => navigate(`/reports/${openedReport.group}`) : undefined}
                  backLabel={openedReport ? "Back to reports" : undefined}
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
                      <EmployeeDashboardView user={user} onNavigateTab={handleTabChange} />
                    ) : (
                      <OverviewView
                        stats={stats}
                        userName={user?.name || user?.username}
                        devices={devices.devices}
                        onViewDevices={() => setActiveTab("devices")}
                        punches={livePunches}
                        canViewDevices={can("devices", "read")}
                        canViewPunches={can("punches", "read") || Boolean(user?.employeeId)}
                        onViewAllPunches={() => setActiveTab("punches")}
                        branchId={selectedBranch !== "ALL" ? (activeBranchObj?.id ?? null) : null}
                        can={can}
                        onNavigate={handleTabChange}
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
                          canAddPunch={canAddPunch}
                      addOpen={addPunchOpen}
                      onAddOpenChange={setAddPunchOpen}
                    />
                  )}

                  {activeTab === "branches" && (
                    <BranchesView
                      branches={org.filteredBranches}
                      canEdit={can("branches", "update")}
                    />
                  )}

                  {activeTab === "departments" && (
                    <DepartmentsView
                      departments={org.filteredDepartments}
                      canUpdate={can("departments", "update")}
                      branches={org.branches}
                    />
                  )}

                  {activeTab === "designations" && (
                    <DesignationsView
                      designations={org.filteredDesignations}
                      canUpdate={can("designations", "update")}
                      branches={org.branches}
                      departments={org.departments}
                    />
                  )}

                  {activeTab === "employees" && (
                    <EmployeesView {...employees.employeesView} canUpdate={can("employees", "update")} canDelete={can("employees", "delete")} />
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

                  {activeTab === "workbench" && !employeePortal && <WorkbenchView can={can} onOpen={handleTabChange} />}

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
                    <AlertsView can={can} userRole={role} />
                  )}

                  {activeTab === "reports" && !employeePortal && can("reports", "read") && (
                    <ReportsView
                      can={can}
                      search={searchQuery}
                      branch={activeBranchObj ? { id: activeBranchObj.id, name: activeBranchObj.name } : null}
                    />
                  )}

                  {activeTab === "holidays" && !employeePortal && can("policy_rules", "read") && <HolidaysView can={can} userRole={role} />}

                  {activeTab === "leave" && !employeePortal && can("leave_requests", "read") && <EmployeeLeaveView can={can} />}

                  {activeTab === "rules" && (
                    <RulesView
                      can={can}
                      userRole={role}
                      branch={activeBranchObj ? { id: activeBranchObj.id, name: activeBranchObj.name } : null}
                    />
                  )}

                  {activeTab === "manual-logs" && !employeePortal && can("manual_logs", "read") && <RequestTypeView can={can} type={RequestType.MANUAL_LOG} />}
                  {activeTab === "overtime" && !employeePortal && can("overtime_requests", "read") && <RequestTypeView can={can} type={RequestType.OVERTIME} />}
                  {activeTab === "training" && !employeePortal && can("training_requests", "read") && <RequestTypeView can={can} type={RequestType.TRAINING} />}

                  {(activeTab === "requests" || activeTab === "my-requests") && (
                    <RequestsView key={activeTab} can={can} mine={activeTab === "my-requests"} />
                  )}

                  {/* 1. SETTINGS & SECURITY HUB (AREA B & G) */}
                  {(activeTab === "settings" ||
                    activeTab === "users" ||
                    activeTab === "permissions" ||
                    activeTab === "audit" ||
                    activeTab === "display") && (
                    <SettingsHubView
                      userRole={role}
                      can={can}
                      activeSubTab={
                        activeTab === "settings"
                          ? "overview"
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

                  {activeTab === "shifts" && employeePortal && <MyShiftsView />}
                </>
              )}
          </main>
        </div>
      </div>

      {/* 4. MODALS (DIALOGS) */}
      <CreateBranchModal {...org.branchModal} />

      <CreateDepartmentModal {...org.deptModal} />

      <CreateDesignationModal {...org.desigModal} />

      <RegisterEmployeeModal {...employees.registerModal} />

      <EditEmployeeModal {...employees.editModal} />
      <DeleteEmployeeModal {...employees.deleteModal} />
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
