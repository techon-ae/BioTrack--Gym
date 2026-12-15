import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { usePermissions } from "../hooks/usePermissions";
import { authApi } from "../services/auth.service";
import { useUiStore } from "../../../stores/useUiStore";
import { REPORT_GROUPS, Role, STRUCTURE_LIST_READERS, reportDefinition, type ReportKind } from "@biometric/shared";
import { Button, Card, ConfirmDialog, EmptyState } from "@biometric/ui";
import { Plus, UserPlus, Building, Search, Lock, Fingerprint } from "lucide-react";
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
import { PunchesView } from "../../punches/components/PunchesView";
import { PersonLogView, type PersonLogFilters } from "../../punches/components/PersonLogView";
import { LiveMonitorView } from "../../punches/components/LiveMonitorView";
import { useLiveVisitors } from "../../punches/hooks/useLiveVisitors";
import { usePunches } from "../../punches/hooks/usePunches";
import { BranchesView } from "../../organization/components/BranchesView";
import { DepartmentsView } from "../../organization/components/DepartmentsView";
import { DesignationsView } from "../../organization/components/DesignationsView";
import { CreateBranchModal } from "../../organization/components/CreateBranchModal";
import { CreateDepartmentModal } from "../../organization/components/CreateDepartmentModal";
import { CreateDesignationModal } from "../../organization/components/CreateDesignationModal";
import { MembersView } from "../../members/components/MembersView";
import { ImportMembersButton } from "../../members/components/ImportMembersButton";
import { MemberGroupsView } from "../../members/components/MemberGroupsView";
import { RegisterMemberModal } from "../../members/components/RegisterMemberModal";
import { TransferMemberModal } from "../../members/components/TransferMemberModal";
import { EditMemberModal } from "../../members/components/EditMemberModal";
import { DeleteMemberModal } from "../../members/components/DeleteMemberModal";
import { MemberBioModal } from "../../members/components/MemberBioModal";
import { TerminateMemberModal } from "../../members/components/TerminateMemberModal";
import { CreateGroupModal } from "../../members/components/CreateGroupModal";
import { SettingsHubView, type SettingsSubTab } from "../../users/components/SettingsHubView";
import { ProfileView } from "../components/ProfileView";
import { ReportsView } from "../../reports/components/ReportsView";
import { DevicesView } from "../../devices/components/DevicesView";
import { DeviceFormModal } from "../../devices/components/DeviceFormModal";
import { DeviceSecretModal } from "../../devices/components/DeviceSecretModal";
import { DeleteDeviceModal } from "../../devices/components/DeleteDeviceModal";
import { useDevices } from "../../devices/hooks/useDevices";
import { useSidebarCounts } from "../../dashboard/hooks/useSidebarCounts";
import { useOrganization } from "../../organization/hooks/useOrganization";
import { useMembers } from "../../members/hooks/useMembers";
import { useUsers } from "../../users/hooks/useUsers";
import { CreateUserModal } from "../../users/components/CreateUserModal";
import { MembershipsView } from "../../memberships/components/MembershipsView";
import { PaymentsView } from "../../payments/components/PaymentsView";
import { PlansView } from "../../gym-setup/components/PlansView";
import { PlanCategoriesView } from "../../gym-setup/components/PlanCategoriesView";
import { PaymentMethodsView } from "../../gym-setup/components/PaymentMethodsView";
import { DiscountsView } from "../../gym-setup/components/DiscountsView";
import { DoorsView } from "../../access-control/components/DoorsView";
import { AreasView } from "../../access-control/components/AreasView";
import { TimezonesView } from "../../access-control/components/TimezonesView";
import { ProductsView } from "../../inventory/components/ProductsView";
import { ProductCategoriesView } from "../../inventory/components/ProductCategoriesView";
import { SuppliersView } from "../../inventory/components/SuppliersView";
import { StockInvoicesView } from "../../inventory/components/StockInvoicesView";
import { PosView } from "../../sales/components/PosView";
import { InvoicesView } from "../../sales/components/InvoicesView";
import { accountName } from "../../users/lib/account-name";
import { useT } from "../../../i18n";
import { tr } from "@/i18n";


/** Every page id that has its own URL (/<id>). Anything else goes back to the dashboard. */
const PAGE_IDS = new Set([
  "dashboard", "punches", "live-monitor", "branches", "departments", "designations", "members", "groups",
  "devices", "reports", "memberships", "payments", "plans", "plan-groups", "payment-methods", "discounts", "products", "product-groups", "suppliers", "stock-invoices", "pos", "invoices", "doors", "areas", "timezones", "settings", "users", "permissions", "audit", "display", "company", "profile",
]);

export const DashboardPage: React.FC = () => {
  const t = useT();
  const { user, logout } = useAuth();
  // The page is chosen by the URL (/members, /devices, ...), so every page has its own link,
  // and the browser back/forward buttons and a refresh keep you where you were.
  const navigate = useNavigate();
  const { tab: routeTab, sub: routeSub } = useParams<{ tab: string; sub?: string }>();
  const activeTab = routeTab ?? "dashboard";
  const setActiveTab = (tab: string) => navigate(`/${tab}`);
  // Closing replaces the address, so Back never lands on someone who was deleted.
  const openMember = useCallback(
    (id: string | null) => (id ? navigate(`/members/${id}`) : navigate("/members", { replace: true })),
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
    memberPortal,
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

  const members = useMembers({
    enabled: can("members", "read"),
    groupsEnabled: can("member_groups", "read"),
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
    members: members.members,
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
    members: members.members,
    groups: members.groups,
    users: users.users,
    devices: devices.allDevices,
  });

  // /members/<id> opens that member beside the list.
  const openMemberId = activeTab === "members" ? (routeSub ?? null) : null;

  const canViewAllPunches = can("punches", "read");
  const [logFilters, setLogFilters] = useState<PersonLogFilters>({ search: "", deviceId: "", verifyMode: "", source: "", day: "" });
  const logBranchId = selectedBranch !== "ALL" ? (activeBranchObj?.id ?? null) : null;
  const punchLog = usePunches({
    enabled: activeTab === "punches",
    mine: !canViewAllPunches,
    branchId: logBranchId,
    filters: {
      search: logFilters.search || undefined,
      deviceId: logFilters.deviceId || undefined,
      verifyMode: logFilters.verifyMode || undefined,
      source: logFilters.source || undefined,
      day: logFilters.day || undefined,
    },
  });
  const liveVisitors = useLiveVisitors(activeTab === "live-monitor" && canViewAllPunches, logBranchId);

  // Today's real punches for the dashboard (live: refetched the moment a terminal sends one).
  const today = useTodayPunches({
    enabled: activeTab === "dashboard" && !memberPortal && can("punches", "read"),
    branchId: selectedBranch !== "ALL" ? (activeBranchObj?.id ?? null) : null,
  });
  const livePunches = useMemo(() => today.recent.map(toLivePunch), [today.recent]);
  useEffect(() => {
    authApi.checkHealth().catch(() => {});
  }, []);

  // The branch picked in the sidebar: its name for headings, its id for the dashboard figures.
  const branchLabel = activeBranchObj?.name || (selectedBranch !== "ALL" ? selectedBranch : tr("all branches"));

  const basePage = pageCopy(activeTab, {
    memberPortal,
    canReadPunches: canViewAllPunches,
    isManager: role === Role.MANAGER,
    branchLabel,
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
        { label: tr("Reports"), onClick: () => navigate("/reports") },
        { label: REPORT_GROUPS.find((g) => g.key === openedReport.group)?.label ?? "", onClick: () => navigate(`/reports/${openedReport.group}`) },
        { label: openedReport.label },
      ]
    : [{ label: meta.section }, ...(page.title !== meta.section ? [{ label: page.title }] : [])];
  const translatedCrumbs = crumbs.map((crumb) => ({ ...crumb, label: t(crumb.label) }));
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
            {tr("Add branch")}
          </Button>
        ) : activeTab === "departments" && can("departments", "create") ? (
          <Button
            variant="primary"
            onClick={() => org.openCreateDept()}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            {tr("Add department")}
          </Button>
        ) : activeTab === "designations" && can("designations", "create") ? (
          <Button
            variant="primary"
            onClick={() => org.openCreateDesig()}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            {tr("Add designation")}
          </Button>
        ) : activeTab === "members" && can("members", "create") ? (
          <>
            <ImportMembersButton />
            <Button
              variant="primary"
              onClick={() => members.openRegister()}
              className="gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {tr("Register member")}
            </Button>
          </>
        ) : activeTab === "groups" && can("member_groups", "create") ? (
          <Button
            variant="primary"
            onClick={() => members.openCreateGroup()}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            {tr("Add group")}
          </Button>
        ) : activeTab === "devices" && can("devices", "create") ? (
          <Button
            variant="primary"
            onClick={devices.openCreate}
            className="gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            {tr("Add device")}
          </Button>
        ) : activeTab === "dashboard" && !memberPortal ? (
          <>
            {can("members", "create") && (
              <Button
                variant="primary"
                onClick={() => members.openRegister()}
                className="gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {tr("Register member")}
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
          membersCount={navCounts.members}
          groupsCount={navCounts.groups}
          usersCount={navCounts.users}
          devicesCount={navCounts.devices}
          branchesList={branchesList}
          onSelectBranch={setSelectedBranch}
          onLogout={logout}
        />

      {/* 2. CONTENT: one white panel on the grey page */}
      <div className="flex-1 min-w-0 p-3 lg:p-4">
        <div className="h-full flex flex-col overflow-hidden rounded-[32px] border border-white/70 bg-panel shadow-float">
          <AppTopBar
            crumbs={translatedCrumbs}
            onHome={() => handleTabChange("dashboard")}
            back={openedReport ? { label: t("Back to reports"), onClick: () => navigate(`/reports/${openedReport.group}`) } : undefined}
            search={memberPortal ? undefined : { can, activeTab, pageTitle: page.title, devices: devices.allDevices, onOpen: openFromSearch }}
            soundEnabled={soundEnabled}
            onToggleSound={toggleSound}
            actions={pageActions}
          />
          <ExpiryNotice />

          <main data-fill-area className="flex-1 min-w-0 overflow-y-auto overscroll-contain px-6 pb-6 pt-2 lg:px-8 lg:pb-8 lg:pt-2 space-y-5">
              {/* No visible title: the breadcrumb names the page. The dashboard (its greeting) and an
                  member's side view (the person's name) head themselves. */}
              {!isSettingsTab && activeTab !== "dashboard" && !openMemberId && (
                <>
                  <h1 className="sr-only">{page.title}</h1>
                  {(selectedBranch !== "ALL" || searchQuery.trim()) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedBranch !== "ALL" && (
                        <FilterChip
                          icon={Building}
                          label={tr("Branch: {selectedBranch}", { selectedBranch })}
                          clearLabel={tr("Show all branches")}
                          onClear={() => setSelectedBranch("ALL")}
                        />
                      )}
                      {searchQuery.trim() && (
                        <FilterChip
                          icon={Search}
                          label={tr("Search: \"{v}\"", { v: searchQuery.trim() })}
                          clearLabel={tr("Clear search")}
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
                    title={tr("You don't have access to {title}", { title: page.title })}
                    description={tr("Your role does not include this page. Ask your company admin if you need it.")}
                    action={
                      <Button variant="outline" size="sm" onClick={() => handleTabChange("dashboard")} className="text-xs">
                        {tr("Go to dashboard")}
                      </Button>
                    }
                  />
                </Card>
              ) : (
                <>
                  {activeTab === "dashboard" && (
                    memberPortal ? (
                      <Card className="mx-auto my-12 max-w-lg border border-slate-200 bg-white">
                        <EmptyState
                          icon={Fingerprint}
                          title={tr("Welcome, {v}", { v: user?.name || accountName(user).split("@")[0] })}
                          description={tr("Your check-ins from the gym's machines are listed under Punches.")}
                          action={
                            <Button variant="outline" size="sm" onClick={() => handleTabChange("punches")} className="text-xs">
                              {tr("Open my punches")}
                            </Button>
                          }
                        />
                      </Card>
                    ) : (
                      <OverviewView
                        branchLabel={branchLabel}
                        branchId={selectedBranch !== "ALL" ? (activeBranchObj?.id ?? null) : null}
                        userName={user?.name || accountName(user).split("@")[0]}
                        punches={livePunches}
                        canViewPunches={can("punches", "read") || Boolean(user?.memberId)}
                        onViewAllPunches={() => setActiveTab("punches")}
                        can={can}
                        onNavigate={handleTabChange}
                      />
                    )
                  )}

                  {activeTab === "punches" &&
                    (canViewAllPunches ? (
                      <PersonLogView
                        punches={punchLog.punches}
                        total={punchLog.total}
                        isLoading={punchLog.isLoading}
                        pagination={punchLog.pagination}
                        filters={logFilters}
                        onFiltersChange={setLogFilters}
                        devices={devices.allDevices.map((d) => ({ id: d.id, name: d.name }))}
                        canAdd={can("punches", "create")}
                      />
                    ) : (
                      <PunchesView
                        punches={punchLog.punches}
                        total={punchLog.total}
                        isLoading={punchLog.isLoading}
                        mine
                        pagination={punchLog.pagination}
                      />
                    ))}

                  {activeTab === "live-monitor" && canViewAllPunches && (
                    <LiveMonitorView visitors={liveVisitors.visitors} isLoading={liveVisitors.isLoading} />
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

                  {activeTab === "members" && (
                    <MembersView
                      {...members.membersView}
                      selectedId={openMemberId}
                      onSelect={openMember}
                      canUpdate={can("members", "update")}
                      canDelete={can("members", "delete")}
                    />
                  )}

                  {activeTab === "groups" && (
                    <MemberGroupsView
                      {...members.groupsView}
                      canUpdate={can("member_groups", "update")}
                      canDelete={can("member_groups", "delete")}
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

                  {activeTab === "memberships" && can("memberships", "read") && <MembershipsView can={can} branches={org.branches} />}
                  {activeTab === "payments" && can("payments", "read") && <PaymentsView can={can} branches={org.branches} />}
                  {activeTab === "plans" && can("subscription_plans", "read") && <PlansView can={can} branches={org.branches} />}
                  {activeTab === "plan-groups" && can("subscription_plans", "read") && <PlanCategoriesView can={can} branches={org.branches} />}
                  {activeTab === "payment-methods" && can("payment_methods", "read") && <PaymentMethodsView can={can} branches={org.branches} />}
                  {activeTab === "discounts" && can("discounts", "read") && <DiscountsView can={can} branches={org.branches} />}

                  {activeTab === "doors" && can("doors", "read") && <DoorsView can={can} branches={org.branches} />}
                  {activeTab === "areas" && can("areas", "read") && <AreasView can={can} branches={org.branches} />}
                  {activeTab === "timezones" && can("timezones", "read") && <TimezonesView can={can} branches={org.branches} />}
                  {activeTab === "products" && can("products", "read") && <ProductsView can={can} branches={org.branches} />}
                  {activeTab === "product-groups" && can("products", "read") && <ProductCategoriesView can={can} branches={org.branches} />}
                  {activeTab === "suppliers" && can("suppliers", "read") && <SuppliersView can={can} branches={org.branches} />}
                  {activeTab === "pos" && can("pos", "read") && <PosView can={can} branches={org.branches} />}
                  {activeTab === "invoices" && (can("invoices", "read") || can("pos", "read")) && <InvoicesView can={can} branches={org.branches} />}
                  {activeTab === "stock-invoices" && can("stock_invoices", "read") && <StockInvoicesView can={can} branches={org.branches} />}

                  {activeTab === "reports" && !memberPortal && can("reports", "read") && (
                    <ReportsView
                      can={can}
                      search={searchQuery}
                      branch={activeBranchObj ? { id: activeBranchObj.id, name: activeBranchObj.name } : null}
                    />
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

      <RegisterMemberModal {...members.registerModal} />

      <EditMemberModal {...members.editModal} />
      <DeleteMemberModal {...members.deleteModal} />
      <MemberBioModal {...members.bioModal} />
      <TransferMemberModal {...members.transferModal} />

      <TerminateMemberModal {...members.terminateModal} />

      <CreateGroupModal {...members.groupModal} />

      <DeviceFormModal {...devices.formModal} />

      <DeleteDeviceModal {...devices.deleteModal} />
      <DeviceSecretModal {...devices.secretModal} />

      <CreateUserModal {...users.createModal} />
    </div>
  );
};
