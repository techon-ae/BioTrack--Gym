import { BrandLogo, BrandMark } from "@/components/BrandMark";
import React, { useEffect, useMemo } from "react";
import { ShoppingCart, Receipt, Banknote,
  LayoutDashboard,
  Zap,
  ArrowUpRight,
  MonitorPlay,
  Building2,
  UserCheck,
  FolderKanban,
  Cpu,
  ShieldCheck,
  Settings,
  Users,
  Shield,
  BarChart3,
  IdCard,
  ClipboardList,
  Layers,
  Dumbbell,
  Wallet,
  Percent,
  Package,
  Boxes,
  Truck,
  PackagePlus,
  DoorOpen,
  MapPin,
  Clock3,
  PanelLeftClose,
  ChevronDown,
  ChevronsUpDown,
  Check,
  Globe,
  Building,
  LogOut,
  CircleUser,
  ScanSearch,
  Ticket,
} from "lucide-react";
import { Role, type AuthUser } from "@biometric/shared";
import { createCan } from "../../auth/lib/permissions";
import { isMemberPortal } from "../../auth/hooks/usePermissions";
import { useUiStore } from "../../../stores/useUiStore";
import { punchesLabel } from "../page-copy";
import { useDirection, useT } from "../../../i18n";
import {
  BranchedMenu,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  type BranchedMenuItem,
} from "@biometric/ui";
import type { BranchItem } from "../../organization/services/organization.service";
import { useIsNarrowScreen } from "../../../lib/useIsNarrowScreen";
import { SidebarNavGroup } from "./SidebarNavGroup";
import { useGymNavCounts } from "../hooks/useGymNavCounts";
import { accountName } from "../../users/lib/account-name";
import { tr } from "@/i18n";

const SETTINGS_CATEGORY = "Settings";

/** The sidebar's labelled groups. Each section of the menu belongs to one; the order inside a group follows the menu. */
// What the front desk does all day first, then the shop, the doors, and the one-time setup.
const NAV_GROUPS: { id: string; label: string; categories: string[] }[] = [
  { id: "daily", label: "Daily operation", categories: ["My work", "Overview", "Members", "My Department", "Gym", "Reports"] },
  { id: "shop", label: "Shop", categories: ["Sales", "Inventory"] },
  { id: "access", label: "Access control", categories: ["Devices"] },
  { id: "setup", label: "Setup", categories: ["Company"] },
];

/** "DAILY OPERATION  -": a muted heading that folds its group of pages. */
/** A small heading over a group of menu sections. Not a button: every group is always open. */
const GroupLabel: React.FC<{ label: string }> = ({ label }) => (
  <p className="px-2.5 pb-1.5 pt-5 text-xs font-semibold text-ink-3">{label}</p>
);

export interface NavSection {
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  items: {
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    count?: string;
    isLive?: boolean;
    isPending?: boolean;
  }[];
}

interface DashboardSidebarProps {
  user: AuthUser | null;
  isSidebarCollapsed: boolean;
  onToggleSidebar?: () => void;
  selectedBranch: string;
  branchesCount: number;
  activeTab: string;
  onTabChange: (tab: string) => void;
  departmentsCount: number;
  designationsCount: number;
  membersCount: number;
  groupsCount: number;
  usersCount?: number;
  devicesCount?: number;
  /** For the branch switcher card under the logo. */
  branchesList: BranchItem[];
  onSelectBranch: (branch: string) => void;
  onLogout: () => void;
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  user,
  isSidebarCollapsed: collapsedByUser,
  branchesCount,
  activeTab,
  onTabChange,
  membersCount,
  groupsCount,
  usersCount,
  devicesCount = 0,
  onToggleSidebar,
  selectedBranch,
  branchesList,
  onSelectBranch,
  onLogout,
}) => {
  // On a phone the full menu would leave no room for the page, so it is always the icon rail.
  const isNarrow = useIsNarrowScreen();
  const isSidebarCollapsed = collapsedByUser || isNarrow;
  const closedNavSections = useUiStore((state) => state.closedNavSections);
  const setNavSectionOpen = useUiStore((state) => state.setNavSectionOpen);
  const openOnlyNavSection = useUiStore((state) => state.openOnlyNavSection);

  const t = useT();
  const flyoutSide = useDirection() === "rtl" ? "left" : "right";
  const role = (user?.role as Role) || Role.EMPLOYEE;
  const isMaster = role === Role.COMPANY_ADMIN;
  const can = useMemo(() => createCan(user), [user]);
  // The badge beside each gym page, like Branches and Departments have.
  const gymCounts = useGymNavCounts(can);

  const canAccessSettings =
    isMaster || can("users", "read") || can("audit_logs", "read");

  const isSettingsActive =
    activeTab === "settings" ||
    activeTab === "users" ||
    activeTab === "permissions" ||
    activeTab === "audit" ||
    activeTab === "display" ||
    activeTab === "company" ||
    activeTab === "system-settings" ||
    activeTab === "whatsapp";

  // Dynamic Navigation Sections strictly scoped to User Role & Active Feature Toggles
  const allNavSections = useMemo((): NavSection[] => {
    // Strict member portal: only their own records, nothing about the company.
    if (isMemberPortal(user)) {
      return [
        {
          category: "My work",
          icon: LayoutDashboard,
          items: [
            { id: "dashboard", label: tr("My Dashboard"), icon: LayoutDashboard },
            { id: "punches", label: tr("My Check-ins"), icon: Zap },
          ],
        },
      ];
    }

    const sections: NavSection[] = [];

    // 1. OVERVIEW. Below this point every item follows its own module right only, so a
    // custom role sees exactly what its permission grid allows.
    const canReadPunches = can("punches", "read");
    sections.push({
      category: "Overview",
      icon: LayoutDashboard,
      items: [
        { id: "dashboard", label: tr("Dashboard"), icon: LayoutDashboard },
        ...(can("memberships", "read") ? [{ id: "front-desk", label: tr("Front desk"), icon: ScanSearch }] : []),
        // Without the punches right, a person linked to a member still sees their own.
        ...(canReadPunches || user?.memberId
          ? [
              {
                id: "punches",
                label: punchesLabel({ canReadPunches, isManager: role === Role.MANAGER }),
                icon: Zap,
              },
            ]
          : []),
        ...(canReadPunches ? [{ id: "live-monitor", label: tr("Live Monitor"), icon: MonitorPlay }] : []),
      ],
    });

    // Gym: memberships sold at the desk.
    const deskItems: NavSection["items"] = [];
    if (can("memberships", "read")) deskItems.push({ id: "memberships", label: "Memberships", icon: IdCard, count: gymCounts["memberships"] });
    // What the desk sells sits beside the sales.
    if (can("subscription_plans", "read")) {
      deskItems.push({ id: "plans", label: "Plans", icon: ClipboardList, count: gymCounts["plans"] });
      deskItems.push({ id: "plan-groups", label: "Plan groups", icon: Layers, count: gymCounts["plan-groups"] });
    }
    if (can("trainers", "read")) deskItems.push({ id: "trainers", label: "Trainers", icon: Dumbbell, count: gymCounts["trainers"] });
    if (can("payments", "read")) deskItems.push({ id: "payments", label: "Payments", icon: Banknote, count: gymCounts["payments"] });
    if (can("pos", "read")) deskItems.push({ id: "day-passes", label: "Single entries", icon: Ticket });
    if (deskItems.length > 0) sections.push({ category: "Gym", icon: IdCard, items: deskItems });
    // Sales: the counter and its invoices.
    const salesItems: NavSection["items"] = [];
    if (can("pos", "read")) salesItems.push({ id: "pos", label: "Point of sale", icon: ShoppingCart });
    if (can("invoices", "read")) salesItems.push({ id: "invoices", label: "Sales invoices", icon: Receipt });
    if (salesItems.length > 0) sections.push({ category: "Sales", icon: ShoppingCart, items: salesItems });
    // Inventory: products, suppliers and the invoices that add stock.
    const inventoryItems: NavSection["items"] = [];
    if (can("products", "read")) {
      inventoryItems.push({ id: "products", label: "Products", icon: Package, count: gymCounts["products"] });
      inventoryItems.push({ id: "product-groups", label: "Product groups", icon: Boxes, count: gymCounts["product-groups"] });
    }
    if (can("suppliers", "read")) inventoryItems.push({ id: "suppliers", label: "Suppliers", icon: Truck, count: gymCounts["suppliers"] });
    if (can("stock_invoices", "read")) inventoryItems.push({ id: "stock-invoices", label: "Purchases", icon: PackagePlus, count: gymCounts["stock-invoices"] });
    if (inventoryItems.length > 0) sections.push({ category: "Inventory", icon: Package, items: inventoryItems });
    // Gym setup lists, each following its own module.
    const gymSetupItems: NavSection["items"] = [];
    if (can("payment_methods", "read")) gymSetupItems.push({ id: "payment-methods", label: "Payment methods", icon: Wallet, count: gymCounts["payment-methods"] });
    if (can("discounts", "read")) gymSetupItems.push({ id: "discounts", label: "Discounts", icon: Percent, count: gymCounts["discounts"] });

    // 2. ORGANIZATION (AREA A): every item follows its own module
    const organizationItems: NavSection["items"] = [];
    if (can("branches", "read")) {
      organizationItems.push({ id: "branches", label: tr("Branches"), icon: Building2, count: `${branchesCount}` });
    }
    // Departments are not in the menu: a member without one goes to the branch's Unassigned department. The page stays, reachable from search.
    // Designations are job titles, which a gym does not use: the page stays, reachable from the search box.
    // One Setup section: the company's structure, then the lists the desk picks from.
    // Member Groups is a setup list, so it sits here and Members stays a single plain entry.
    if (can("member_groups", "read")) {
      organizationItems.push({ id: "groups", label: tr("Member Groups"), icon: FolderKanban, count: `${groupsCount}` });
    }
    const companyItems = [...organizationItems, ...gymSetupItems];
    if (companyItems.length > 0) {
      sections.push({ category: "Company", icon: Building2, items: companyItems });
    }

    // 3. WORKFORCE (AREA C): every item follows its own module
    const workforceItems: NavSection["items"] = [];
    if (can("members", "read")) {
      workforceItems.push({
        id: "members",
        label: role === Role.MANAGER ? tr("My Team") : tr("Members"),
        icon: UserCheck,
        count: `${membersCount}`,
      });
    }
    // The Biometric PINs page is not in the menu (the page itself and its permission stay).
    if (workforceItems.length > 0) {
      sections.push({ category: role === Role.MANAGER ? "My Department" : "Members", icon: Users, items: workforceItems });
    }

    // 4. DEVICES & HARDWARE (AREA D): every item follows its own module
    const deviceItems: NavSection["items"] = [];
    if (can("devices", "read")) {
      deviceItems.push({ id: "devices", label: tr("Devices"), icon: Cpu, count: `${devicesCount}` });
    }
    if (can("doors", "read")) deviceItems.push({ id: "doors", label: "Doors", icon: DoorOpen, count: gymCounts["doors"] });
    if (can("areas", "read")) deviceItems.push({ id: "areas", label: "Areas", icon: MapPin, count: gymCounts["areas"] });
    if (can("timezones", "read")) deviceItems.push({ id: "timezones", label: "Access hours", icon: Clock3, count: gymCounts["timezones"] });
    if (deviceItems.length > 0) {
      sections.push({ category: "Devices", icon: Cpu, items: deviceItems });
    }

    // Reports is one page, so it is its own entry in the menu.
    if (can("reports", "read")) {
      sections.push({ category: "Reports", icon: BarChart3, items: [{ id: "reports", label: tr("Reports"), icon: BarChart3 }] });
    }

    // 7. SETTINGS & SECURITY (AREA B & G) - Strictly filtered.
    // The sidebar shows one pinned Settings link; these pages only list when searching.
    if (canAccessSettings) {
      const settingsItems: NavSection["items"] = [
        {
          id: "settings",
          label: tr("Settings overview"),
          icon: Settings,
        },
      ];

      if (can("users", "read")) {
        settingsItems.push({
          id: "users",
          label: tr("Accounts"),
          icon: Users,
          count: usersCount ? `${usersCount}` : undefined,
        });
      }

      // Role Permissions (RBAC): ONLY Company Admin
      if (isMaster) {
        settingsItems.push({
          id: "permissions",
          label: tr("Roles and permissions"),
          icon: Shield,
        });
      }

      if (can("audit_logs", "read")) {
        settingsItems.push({
          id: "audit",
          label: tr("Activity log"),
          icon: ShieldCheck,
        });
      }

      sections.push({
        category: SETTINGS_CATEGORY,
        icon: Settings,
        items: settingsItems,
      });
    }

    return sections;
  }, [
    role,
    can,
    isMaster,
    canAccessSettings,
    branchesCount,
    membersCount,
    groupsCount,
    usersCount,
    devicesCount,
    gymCounts,
    user,
  ]);

  const activeCategory = useMemo(
    () => allNavSections.find((sec) => sec.items.some((item) => item.id === activeTab))?.category ?? null,
    [allNavSections, activeTab],
  );

  // Going to a page from elsewhere (header, overview cards) reveals its section
  useEffect(() => {
    if (activeCategory) openOnlyNavSection(activeCategory, allNavSections.map((s) => s.category));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a page change should re-open its section, not a count update
  }, [activeTab, activeCategory]);

  const filteredNavSections = useMemo(() => allNavSections.filter((sec) => sec.category !== SETTINGS_CATEGORY), [allNavSections]);

  // The menu split into its labelled groups (a section not named in any group goes under "Daily operation").
  const navGroups = useMemo(() => {
    const known = new Set(NAV_GROUPS.flatMap((g) => g.categories));
    return NAV_GROUPS.map((g) => ({
      ...g,
      // The order inside a group is the order written in NAV_GROUPS, not the order the pages were added.
      sections: filteredNavSections
        .filter((sec) => g.categories.includes(sec.category) || (g.id === "daily" && !known.has(sec.category)))
        .sort((a, b) => g.categories.indexOf(a.category) - g.categories.indexOf(b.category)),
    })).filter((g) => g.sections.length > 0);
  }, [filteredNavSections]);

  // The expanded sidebar: each section is a heading with its pages (icon and count) underneath.
  const toMenuItems = (sections: NavSection[]): BranchedMenuItem[] =>
    sections.map((sec) =>
      // A section that is just one page (Reports, Devices) is a plain entry, with nothing to open.
      ["Reports", "Devices", "Members", "My Department"].includes(sec.category) && sec.items.length === 1
        ? { label: t(sec.category), icon: <sec.icon className="h-[18px] w-[18px]" />, value: sec.items[0].id }
        : {
            label: t(sec.category),
            icon: <sec.icon className="h-[18px] w-[18px]" />,
            // Pages are plain text under their section, like a tree.
            children: sec.items.map(({ id, label, count }) => ({ value: id, label: t(label), badge: id === "live-monitor" ? <ArrowUpRight className="h-3.5 w-3.5" aria-label={t("Opens in a new tab")} /> : count })),
          }
    );

  /** A click on a section heading folds or unfolds it. */
  const toggleSection = (label: string, open: boolean) => {
    if (open) openOnlyNavSection(label, allNavSections.map((s) => s.category));
    else setNavSectionOpen(label, false);
  };

  const initials = (accountName(user) || "AD").slice(0, 2).toUpperCase();
  const builtInDisplay = {
    COMPANY_ADMIN: {
      label: tr("Administrator"),
      color: "text-purple-700 bg-purple-50 border-purple-200/60",
    },
    BRANCH_ADMIN: {
      label: tr("Branch Admin"),
      color: "text-emerald-700 bg-emerald-50 border-emerald-200/60",
    },
    HR_ADMIN: {
      label: tr("HR Admin"),
      color: "text-blue-700 bg-blue-50 border-blue-200/60",
    },
    MANAGER: {
      label: tr("Dept Manager"),
      color: "text-amber-700 bg-amber-50 border-amber-200/60",
    },
    EMPLOYEE: {
      label: tr("Staff Member"),
      color: "text-slate-700 bg-slate-100 border-slate-200/60",
    },
    CUSTOMER: {
      label: tr("Customer"),
      color: "text-slate-700 bg-slate-100 border-slate-200/60",
    },
    TRAINER: {
      label: tr("Trainer"),
      color: "text-sky-700 bg-sky-50 border-sky-200/60",
    },
    MONITOR: {
      label: tr("Monitor"),
      color: "text-indigo-700 bg-indigo-50 border-indigo-200/60",
    },
  }[role] || {
    label: role,
    color: "text-slate-700 bg-slate-100 border-slate-200/60",
  };
  // A company-made role shows its own name.
  const roleDisplay = user?.customRoleName ? { ...builtInDisplay, label: user.customRoleName } : builtInDisplay;


  const settingsButton = (
    <button
      type="button"
      onClick={() => onTabChange("settings")}
      title={t("Settings")}
      aria-label={isSidebarCollapsed ? t("Settings") : undefined}
      aria-current={isSettingsActive ? "page" : undefined}
      className={`group flex w-full items-center gap-3 rounded-full py-2 text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
        isSidebarCollapsed ? "justify-center px-0" : "px-2.5"
      } ${isSettingsActive ? "border border-white bg-white text-ink shadow-card" : "border border-transparent text-ink-2 hover:bg-row-hover hover:text-ink"}`}
    >
      <Settings className={`h-[18px] w-[18px] shrink-0 ${isSettingsActive ? "text-ink" : "text-ink-3 group-hover:text-ink-2"}`} />
      {!isSidebarCollapsed && <span className="flex-1 truncate text-start">{t("Settings")}</span>}
    </button>
  );

  const memberPortal = isMemberPortal(user);
  // With only one branch to work in there is nothing to switch: show that branch itself.
  const openBranches = branchesList.filter((b) => b.isActive !== false);
  const onlyBranch = openBranches.length === 1 ? openBranches[0] : null;
  const isFixedBranch = Boolean(onlyBranch) || (openBranches.length === 0 && role !== Role.COMPANY_ADMIN);
  const pickedBranch = onlyBranch ?? (selectedBranch !== "ALL" ? branchesList.find((b) => b.name.toLowerCase() === selectedBranch.toLowerCase()) : undefined);
  const switcherTitle =
    pickedBranch?.name ??
    (selectedBranch !== "ALL" && !isFixedBranch
      ? selectedBranch
      : isFixedBranch
        ? t("My branch")
        : user?.scope?.branchIds
          ? t("All my branches")
          : t("All branches"));
  const people = (n: number) => (n === 1 ? `1 ${t("member")}` : t("{count} members", { count: n }));
  const totalPeople = openBranches.reduce((sum, b) => sum + (b.memberCount ?? 0), 0);
  const switcherHint = pickedBranch
    ? people(pickedBranch.memberCount ?? 0)
    : openBranches.length > 0
      ? t("{branches} branches, {members}", { branches: openBranches.length, members: people(totalPeople) })
      : t("No branch yet");

  const switcherCard = (
    <span
      className={`flex w-full items-center gap-3 text-start ${
        isSidebarCollapsed ? "justify-center" : "rounded-full border border-white bg-white px-2.5 py-2 shadow-card"
      } ${isFixedBranch ? "" : "transition-shadow group-hover:shadow-float"}`}
      title={isFixedBranch ? switcherTitle : undefined}
    >
      {/* The same plain icon as the menu rows below; on its own it needs a circle to look clickable. */}
      <span className={`flex shrink-0 items-center justify-center ${isSidebarCollapsed ? "h-9 w-9 rounded-full border border-white bg-white shadow-card" : ""}`}>
        <Building2 className="h-[18px] w-[18px] text-ink" aria-hidden="true" />
      </span>
      {!isSidebarCollapsed && (
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold leading-tight text-ink">{switcherTitle}</span>
            <span className="mt-0.5 block truncate text-[11px] leading-tight text-ink-3">{switcherHint}</span>
          </span>
          {!isFixedBranch && <ChevronsUpDown className="h-4 w-4 shrink-0 text-ink-3 group-hover:text-primary" aria-hidden="true" />}
        </>
      )}
    </span>
  );

  return (
    <aside
      className={`${
        isSidebarCollapsed ? "w-[72px]" : "w-60"
      } bg-transparent flex flex-col shrink-0 min-h-0 h-full overflow-hidden transition-[width] duration-200 ease-in-out select-none`}
    >
      {/* Brand + collapse */}
      <div className={`flex h-[72px] shrink-0 items-center ${isSidebarCollapsed ? "justify-center" : "justify-between px-4"}`}>
        {isSidebarCollapsed ? (
          <button
            type="button"
            onClick={onToggleSidebar}
            title={t("Expand sidebar")}
            aria-label={t("Expand sidebar")}
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            {/* 48 px draws the symbol as large as it is inside the full logo at the same height. */}
            <BrandMark className="h-12 w-12 max-w-none" />
          </button>
        ) : (
          <>
            <div className="flex min-w-0 items-center">
              <BrandLogo className="h-12 w-auto max-w-full" />
            </div>
            {onToggleSidebar && !isNarrow && (
              <button
                type="button"
                onClick={onToggleSidebar}
                title={t("Collapse sidebar")}
                aria-label={t("Collapse sidebar")}
                className="rounded-full bg-white p-1.5 text-ink-2 shadow-card hover:bg-row-hover hover:text-ink transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                <PanelLeftClose className="h-[18px] w-[18px]" />
              </button>
            )}
          </>
        )}
      </div>

      {/* Branch switcher */}
      {!memberPortal && (
        <div className={isSidebarCollapsed ? "px-3 pb-2" : "px-3 pb-3"}>
          {isFixedBranch ? (
            switcherCard
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="group w-full rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30" title={switcherTitle}>
                  {switcherCard}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side={isSidebarCollapsed ? flyoutSide : "bottom"} className="w-60 p-1.5 max-h-80 overflow-y-auto">
                <DropdownMenuLabel>{t("Switch branch")}</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => onSelectBranch("ALL")} className="cursor-pointer flex items-center gap-2">
                  <Globe className="h-4 w-4 text-ink-3" />
                  <span className="flex-1">{t(user?.scope && user.scope.branchIds ? "All my branches" : "All branches")}</span>
                  {selectedBranch === "ALL" && <Check className="h-4 w-4 text-primary" />}
                </DropdownMenuItem>
                {branchesList.length > 0 && <DropdownMenuSeparator />}
                {branchesList.map((b) => (
                  <DropdownMenuItem key={b.id} onClick={() => onSelectBranch(b.name)} className="cursor-pointer flex items-center gap-2">
                    <Building className="h-4 w-4 text-ink-3" />
                    <span className="flex-1 truncate">{b.name}</span>
                    <span className="text-[11px] tabular-nums text-ink-3">{b.memberCount ?? 0}</span>
                    {selectedBranch.toLowerCase() === b.name.toLowerCase() && <Check className="h-4 w-4 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {isSidebarCollapsed ? (
          <div className="space-y-0.5">
            {filteredNavSections.map((sec) => (
              <SidebarNavGroup key={sec.category} section={sec} activeTab={activeTab} onTabChange={onTabChange} />
            ))}
          </div>
        ) : (
          <>
            {navGroups.map((group) => {
              const items = toMenuItems(group.sections);
              return (
                <div key={group.id}>
                  <GroupLabel label={t(group.label)} />
                  <BranchedMenu
                    items={items}
                    indent={36}
                    active={activeTab}
                    open={group.sections.flatMap((sec, i) => (!closedNavSections.includes(sec.category) ? [i] : []))}
                    onToggle={(i, open) => toggleSection(group.sections[i].category, open)}
                    onSelect={onTabChange}
                  />
                </div>
              );
            })}

            {canAccessSettings && (
              <div>
                <GroupLabel label={t("System options")} />
                {settingsButton}
              </div>
            )}
          </>
        )}
        {isSidebarCollapsed && canAccessSettings && <div className="pt-1">{settingsButton}</div>}

        {filteredNavSections.length === 0 && <div className="p-4 text-center text-xs text-ink-3">{t("No pages available")}</div>}
      </div>

      {/* Account */}
      <div className="shrink-0 p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={`flex w-full items-center gap-2.5 rounded-lg p-1.5 text-start hover:bg-row-hover transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                isSidebarCollapsed ? "justify-center" : ""
              }`}
              title={`${accountName(user)} (${t(roleDisplay.label)})`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">{initials}</span>
              {!isSidebarCollapsed && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium leading-tight text-ink">{accountName(user)}</span>
                    <span className="block truncate text-[11px] leading-tight text-ink-3">{t(roleDisplay.label)}</span>
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-ink-3" />
                </>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="w-56 p-1.5">
            <div className="px-2 py-2">
              <p className="truncate text-sm font-semibold text-ink">{accountName(user)}</p>
                            <p className="mt-0.5 text-xs text-ink-3">{t(roleDisplay.label)}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onTabChange("profile")} className="cursor-pointer font-medium">
              <CircleUser className="me-2 h-4 w-4" />
              {t("My profile")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onLogout} className="cursor-pointer font-medium text-bad">
              <LogOut className="me-2 h-4 w-4" />
              {t("Sign out")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
};
