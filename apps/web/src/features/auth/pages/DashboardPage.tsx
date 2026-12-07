import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { canReadAny, MY_PAGES, REQUEST_MODULES, usePermissions } from "../hooks/usePermissions";
import { authApi } from "../services/auth.service";
import { useUiStore } from "../../../stores/useUiStore";
import { REPORT_GROUPS, RequestType, Role, STRUCTURE_LIST_READERS, reportDefinition, type ReportKind } from "@biometric/shared";
import { Button, Card, ConfirmDialog, EmptyState } from "@biometric/ui";
import { Plus, UserPlus, Building, Search, Lock } from "lucide-react";
import { pageCopy } from "../../dashboard/page-copy";
import { FilterChip } from "../../dashboard/components/FilterChip";

// Modular Subcomponents
import { AppTopBar } from "../../dashboard/components/AppTopBar";
import { ExpiryNotice } from "../../dashboard/components/ExpiryNotice";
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
import { ImportEmployeesButton } from "../../employees/components/ImportEmployeesButton";
import { EmployeeGroupsView } from "../../employees/components/EmployeeGroupsView";
import { RegisterEmployeeModal } from "../../employees/components/RegisterEmployeeModal";
import { TransferEmployeeModal } from "../../employees/components/TransferEmployeeModal";
import { EditEmployeeModal } from "../../employees/components/EditEmployeeModal";
import { DeleteEmployeeModal } from "../../employees/components/DeleteEmployeeModal";
import { TerminateEmployeeModal } from "../../employees/components/TerminateEmployeeModal";
import { CreateGroupModal } from "../../employees/components/CreateGroupModal";
import { SettingsHubView, type SettingsSubTab } from "../../users/components/SettingsHubView";
import { ProfileView } from "../components/ProfileView";
import { ShiftsView } from "../../shifts/components/ShiftsView";
import { WorkbenchView } from "../../dashboard/components/WorkbenchView";
import { MyShiftsView } from "../../shifts/components/MyShiftsView";
import { RulesView } from "../../rules/components/RulesView";
import { HolidaysView } from "../../rules/components/HolidaysView";
import { EmployeeLeaveView } from "../../requests/components/EmployeeLeaveView";
import { AttendanceView } from "../../attendance/components/AttendanceView";
import { MyAttendanceView } from "../../attendance/components/MyAttendanceView";
import { MyPayslipsView } from "../../payroll/components/MyPayslipsView";
import { AlertsView } from "../../alerts/components/AlertsView";
import { ReportsView } from "../../reports/components/ReportsView";
import { RequestsView } from "../../requests/components/RequestsView";
import { RequestTypeView } from "../../requests/components/RequestTypeView";
import { usePendingCounts } from "../../requests/hooks/useRequests";
import { NotificationsButton } from "../../requests/components/NotificationsButton";
import { AssistantWidget } from "../../assistant/components/AssistantWidget";
import { DevicesView } from "../../devices/components/DevicesView";
import { PayrollView } from "../../payroll/components/PayrollView";
import { DeviceFormModal } from "../../devices/components/DeviceFormModal";
import { DeviceSecretModal } from "../../devices/components/DeviceSecretModal";
import { DeleteDeviceModal } from "../../devices/components/DeleteDeviceModal";
import { useDevices } from "../../devices/hooks/useDevices";
import { useSidebarCounts } from "../../dashboard/hooks/useSidebarCounts";
import { useOrganization } from "../../organization/hooks/useOrganization";
import { useEmployees } from "../../employees/hooks/useEmployees";
import { useUsers } from "../../users/hooks/useUsers";
import { CreateUserModal } from "../../users/components/CreateUserModal";
import { accountName } from "../../users/lib/account-name";


/** Every page id that has its own URL (/<id>). Anything else goes back to the dashboard. */
const PAGE_IDS = new Set([
  "dashboard", "workbench", "punches", "branches", "departments", "designations", "employees", "groups",
  "devices", "shifts", "daily", "my-attendance", "leave", "holidays", "rules", "alerts", "reports", "payroll", "my-payslips",
  "requests", "manual-logs", "overtime", "training", "shift-change", "my-requests", "settings", "users", "permissions", "audit", "display", "company", "profile",
]);

export const DashboardPage: React.FC = () => {
  const { user, logout } = useAuth();
  // The page is chosen by the URL (/employees, /devices, ...), so every page has its own link,
  // and the browser back/forward buttons and a refresh keep you where you were.
  const navigate = useNavigate();
  const { tab: routeTab, sub: routeSub } = useParams<{ tab: string; sub?: string }>();
  const activeTab = routeTab ?? "dashboard";
  const setActiveTab = (tab: string) => navigate(`/${tab}`);
  // Closing replaces the address, so Back never lands on someone who was deleted.
  const openEmployee = useCallback(
    (id: string | null) => (id ? navigate(`/employees/${id}`) : navigate("/employees", { replace: true })),
    [navigate]
  );

  const isSettingsTab =
    activeTab === "settings" ||
    activeTab === "users" ||
    activeTab === "permissions" ||
    activeTab === "audit" ||
    activeTab === "display" ||
    activeTab === "company";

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

  // /employees/<id> opens that employee beside the list.
  const openEmployeeId = activeTab === "employees" ? (routeSub ?? null) : null;
  const canHandleRequests = canReadAny(can, REQUEST_MODULES);
  const pendingRequestCounts = usePendingCounts(canHandleRequests);
  const pendingRequests = Object.values(pendingRequestCounts.data ?? {}).reduce((a, b) => a + b, 0);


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
          <>
            <ImportEmployeesButton />
            <Button
              variant="primary"
              onClick={() => employees.openRegister()}
              className="gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Register employee
            </Button>
          </>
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
            back={openedReport ? { label: "Back to reports", onClick: () => navigate(`/reports/${openedReport.group}`) } : undefined}
            search={employeePortal ? undefined : { can, activeTab, pageTitle: page.title, devices: devices.allDevices, onOpen: openFromSearch }}
            soundEnabled={soundEnabled}
            onToggleSound={toggleSound}
            notifications={
              !employeePortal && canHandleRequests ? <NotificationsButton count={pendingRequests} can={can} onOpenPage={handleTabChange} /> : undefined
            }
            actions={pageActions}
          />
          <ExpiryNotice />

          <main data-fill-area className="flex-1 min-w-0 overflow-y-auto overscroll-contain px-6 pb-6 pt-2 lg:px-8 lg:pb-8 lg:pt-2 space-y-5">
              {/* No visible title: the breadcrumb names the page. The dashboard (its greeting), the Workbench (its
                  headings) and an employee's side view (the person's name) head themselves. */}
              {!isSettingsTab && activeTab !== "dashboard" && activeTab !== "workbench" && !openEmployeeId && (
                <>
                  <h1 className="sr-only">{page.title}</h1>
                  {(selectedBranch !== "ALL" || searchQuery.trim()) && (
                    <div className="flex flex-wrap items-center gap-2">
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
                    </div>
                  )}
                </>
              )}

              {/* VIEW ROUTING */}
              {!isTabPermitted ? (
                <Card className="mx-auto my-12 max-w-lg border border-slate-200 bg-white">
                  <EmptyState
                    icon={Lock}
                    title={`You don't have access to ${page.title}`}
                    description={
                      MY_PAGES.has(activeTab) && !user?.employeeId
                        ? "This page shows your own records, and your login is not linked to an employee record."
                        : "Your role does not include this page. Ask your company admin if you need it."
                    }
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
                        userName={user?.name || accountName(user).split("@")[0]}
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
                      branchId={selectedBranch !== "ALL" ? (activeBranchObj?.id ?? null) : null}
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
                    <EmployeesView
                      {...employees.employeesView}
                      selectedId={openEmployeeId}
                      onSelect={openEmployee}
                      canUpdate={can("employees", "update")}
                      canDelete={can("employees", "delete")}
                      attendance={{
                        read: can("daily_attendance", "read"),
                        recalculate: can("daily_attendance", "update"),
                        addPunch: can("manual_logs", "create") && can("manual_logs", "update"),
                      }}
                    />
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
                  {activeTab === "my-payslips" && user?.employeeId && <MyPayslipsView />}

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

                  {activeTab === "payroll" && !employeePortal && can("payroll", "read") && (
                    <PayrollView can={can} onOpen={handleTabChange} />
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
                  {activeTab === "shift-change" && !employeePortal && can("shift_change_requests", "read") && <RequestTypeView can={can} type={RequestType.SHIFT_CHANGE} />}

                  {(activeTab === "requests" || activeTab === "my-requests") && (
                    <RequestsView key={activeTab} can={can} mine={activeTab === "my-requests"} />
                  )}

                  {/* 1. SETTINGS & SECURITY HUB (AREA B & G) */}
                  {(activeTab === "settings" ||
                    activeTab === "users" ||
                    activeTab === "permissions" ||
                    activeTab === "audit" ||
                    activeTab === "display" ||
                    activeTab === "company") && (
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

                  {activeTab === "shifts" && employeePortal && <MyShiftsView />}

                  {activeTab === "profile" && user && <ProfileView user={user} />}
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

      <CreateUserModal {...users.createModal} />

      <AssistantWidget can={can} hasOwnRecords={Boolean(user?.employeeId)} />
    </div>
  );
};
