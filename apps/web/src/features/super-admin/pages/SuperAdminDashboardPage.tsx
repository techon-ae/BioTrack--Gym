import React, { useEffect, useState, useMemo } from "react";
import { useSuperAdminAuth } from "../context/SuperAdminAuthContext";
import { superAdminApi, type CompanyItem } from "../services/super-admin.service";
import { CreateCompanyModal } from "../components/CreateCompanyModal";
import {
  Button,
  Card,
  Badge,
  toast,
  DataTable,
  type ColumnDef,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Input,
} from "@biometric/ui";
import {
  Building2,
  ShieldCheck,
  Users,
  AlertTriangle,
  Search,
  Plus,
  RefreshCw,
  LogOut,
  Cpu,
  Shield,
  Clock,
  MoreVertical,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  Radio,
  Database,
  Activity,
  CreditCard,
  KeyRound,
  Server,
  ArrowUpRight,
} from "lucide-react";

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  count?: string;
}

interface NavSection {
  category: string;
  items: NavItem[];
}

export const SuperAdminDashboardPage: React.FC = () => {
  const { admin, logout } = useSuperAdminAuth();
  const [companies, setCompanies] = useState<CompanyItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<string>("companies");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  // Radix Dialog Modals state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isReleaseDeviceModalOpen, setIsReleaseDeviceModalOpen] = useState(false);
  const [releaseSerialInput, setReleaseSerialInput] = useState("");
  const [isReleasing, setIsReleasing] = useState(false);

  const loadCompanies = async () => {
    setIsLoading(true);
    try {
      const res = await superAdminApi.getCompanies();
      setCompanies(res.companies || []);
    } catch (err: any) {
      toast.error("Failed to load companies: " + (err.message || "Network error"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCompanies();
  }, []);

  const handleSuspend = async (companyId: string) => {
    if (
      !confirm(
        "Are you sure you want to suspend this company? All active employee sessions will be terminated immediately."
      )
    ) {
      return;
    }
    try {
      const res = await superAdminApi.suspendCompany(companyId);
      toast.warning(res.message);
      loadCompanies();
    } catch (err: any) {
      toast.error(err.message || "Failed to suspend company");
    }
  };

  const handleReactivate = async (companyId: string) => {
    try {
      const res = await superAdminApi.reactivateCompany(companyId);
      toast.success(res.message);
      loadCompanies();
    } catch (err: any) {
      toast.error(err.message || "Failed to reactivate company");
    }
  };

  const handleReleaseDeviceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseSerialInput.trim()) return;

    setIsReleasing(true);
    try {
      const res = await superAdminApi.releaseDeviceSerial(releaseSerialInput.trim());
      toast.success(res.message);
      setIsReleaseDeviceModalOpen(false);
      setReleaseSerialInput("");
      loadCompanies();
    } catch (err: any) {
      toast.error(err.message || "Failed to release device serial");
    } finally {
      setIsReleasing(false);
    }
  };

  const filteredCompanies = useMemo(() => {
    return companies.filter(
      (c) =>
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        c.slug.toLowerCase().includes(search.toLowerCase())
    );
  }, [companies, search]);

  const activeCount = companies.filter((c) => c.status === "ACTIVE").length;
  const suspendedCount = companies.filter((c) => c.status === "SUSPENDED").length;
  const totalEmployees = companies.reduce(
    (acc, c) => acc + (c.usage?.employees || 0),
    0
  );
  const totalDevices = companies.reduce(
    (acc, c) => acc + (c.usage?.devices || 0),
    0
  );

  // TanStack Table Column Definitions
  const columns = useMemo<ColumnDef<CompanyItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Company & Corporate ID",
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div>
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-400 shrink-0" />
                <span className="font-semibold text-white text-sm">{c.name}</span>
              </div>
              <span className="font-mono text-[11px] text-blue-300 bg-blue-950/70 px-2 py-0.5 rounded border border-blue-800/60 inline-block mt-1">
                ID: {c.slug}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const status = row.original.status;
          return (
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                status === "ACTIVE"
                  ? "bg-emerald-950 text-emerald-400 border border-emerald-800/60"
                  : status === "SUSPENDED"
                  ? "bg-amber-950 text-amber-400 border border-amber-800/60"
                  : "bg-slate-800 text-slate-400 border border-slate-700"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                  status === "ACTIVE"
                    ? "bg-emerald-400"
                    : status === "SUSPENDED"
                    ? "bg-amber-400"
                    : "bg-slate-400"
                }`}
              ></span>
              {status}
            </span>
          );
        },
      },
      {
        accessorKey: "timezone",
        header: "Timezone",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-slate-300 text-xs">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>{row.original.timezone}</span>
          </div>
        ),
      },
      {
        accessorKey: "planCode",
        header: "Subscription Plan",
        cell: ({ row }) => (
          <span className="text-xs font-semibold text-slate-200 bg-slate-800 px-2 py-1 rounded border border-slate-700">
            {row.original.planCode || "PRO"}
          </span>
        ),
      },
      {
        id: "usage",
        header: "Resource Usage",
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-1.5 text-slate-200 font-medium">
                <Users className="w-3.5 h-3.5 text-blue-400" />
                <span>
                  {c.usage?.employees || 0}
                  {c.maxEmployees ? ` / ${c.maxEmployees}` : " (unlimited)"}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <Cpu className="w-3 h-3 text-slate-500" />
                  {c.usage?.devices || 0}
                  {c.maxDevices ? ` / ${c.maxDevices}` : ""}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-slate-500" />
                  {c.usage?.branches || 0} branches
                </span>
              </div>
            </div>
          );
        },
      },
      {
        id: "actions",
        header: () => <span className="text-right block">Actions</span>,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="text-right">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="dark"
                    size="sm"
                    className="h-8 w-8 p-0 border-slate-800 hover:bg-slate-800 text-slate-300"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent dark sideOffset={6} align="end">
                  {c.status === "ACTIVE" ? (
                    <DropdownMenuItem
                      dark
                      onClick={() => handleSuspend(c.id)}
                      className="text-amber-400 hover:text-amber-300"
                    >
                      <XCircle className="w-3.5 h-3.5 mr-2" />
                      Suspend Company
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      dark
                      onClick={() => handleReactivate(c.id)}
                      className="text-emerald-400 hover:text-emerald-300"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 mr-2" />
                      Reactivate Company
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    dark
                    onClick={() => {
                      setIsReleaseDeviceModalOpen(true);
                    }}
                    className="text-slate-300"
                  >
                    <Cpu className="w-3.5 h-3.5 mr-2" />
                    Release Device Serial
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    []
  );

  const navSections: NavSection[] = [
    {
      category: "CORE TENANCY",
      items: [
        {
          id: "companies",
          label: "Client Companies",
          icon: Building2,
          count: `${companies.length}`,
        },
        {
          id: "plans",
          label: "Subscription Plans",
          icon: CreditCard,
          badge: "3 Plans",
        },
      ],
    },
    {
      category: "HARDWARE FLEET",
      items: [
        {
          id: "devices",
          label: "Global Terminals",
          icon: Cpu,
          count: `${totalDevices} Online`,
        },
        {
          id: "releases",
          label: "License Allocation",
          icon: Layers,
        },
      ],
    },
    {
      category: "PLATFORM SECURITY",
      items: [
        {
          id: "audit",
          label: "Master Audit Logs",
          icon: ShieldCheck,
          badge: "Live",
        },
        {
          id: "database",
          label: "PostgreSQL RLS",
          icon: Database,
        },
      ],
    },
    {
      category: "ROOT ADMIN",
      items: [
        {
          id: "admins",
          label: "Root Administrators",
          icon: Users,
          count: "1",
        },
        {
          id: "system",
          label: "System Telemetry",
          icon: Activity,
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* ========================================================= */}
      {/* SUPER ADMIN TOP HEADER                                    */}
      {/* ========================================================= */}
      <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-30 shadow-sm">
        <div className="px-4 sm:px-6 lg:px-8 flex justify-between items-center h-16 gap-4">
          {/* Logo & Console Title */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors focus:outline-none"
              title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {isSidebarCollapsed ? (
                <ChevronRight className="w-5 h-5 text-slate-300" />
              ) : (
                <ChevronLeft className="w-5 h-5 text-slate-300" />
              )}
            </button>

            <div className="w-10 h-10 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-xl flex items-center justify-center text-white shadow-md">
              <Shield className="w-5 h-5" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base text-white tracking-tight">
                  Super Admin <span className="text-blue-400">Master Console</span>
                </span>
                <span className="bg-blue-950 text-blue-300 border border-blue-800/80 text-[10px] font-mono px-2 py-0.5 rounded">
                  root-v3.2
                </span>
              </div>
              <p className="text-[11px] text-slate-400 uppercase tracking-wider font-mono flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                System Control Room • Multi-Tenant Core
              </p>
            </div>
          </div>

          {/* Center Hardware / DB Health Indicator */}
          <div className="hidden lg:flex items-center gap-3 bg-slate-950/80 px-3.5 py-1.5 rounded-lg border border-slate-800">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-xs font-mono text-slate-300 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-emerald-400" />
              Push Port 4370 TCP Active
            </span>
            <span className="text-slate-700">|</span>
            <span className="text-xs font-mono text-slate-400">
              PostgreSQL Row-Level Security Enforced
            </span>
          </div>

          {/* Right Tools: Refresh, Device Release Trigger, Radix Dropdown Profile */}
          <div className="flex items-center gap-3 shrink-0">
            <Button
              variant="dark"
              size="sm"
              onClick={loadCompanies}
              disabled={isLoading}
              className="text-xs flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
              Refresh
            </Button>

            <Button
              variant="dark"
              size="sm"
              onClick={() => setIsReleaseDeviceModalOpen(true)}
              className="text-xs text-blue-400 border-slate-800 hover:bg-slate-800 flex items-center gap-1.5 hidden sm:flex"
            >
              <Cpu className="w-3.5 h-3.5" />
              Release Device
            </Button>

            <div className="h-6 w-px bg-slate-800"></div>

            {/* Super Admin Radix Dropdown Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-slate-800 transition-colors text-left focus:outline-none">
                  <div className="w-8 h-8 rounded-full bg-blue-600/30 border border-blue-500/40 text-blue-300 font-bold flex items-center justify-center text-xs">
                    {(admin?.name || "SA").substring(0, 2).toUpperCase()}
                  </div>
                  <div className="text-right text-xs hidden sm:block">
                    <p className="font-semibold text-slate-200 leading-tight">
                      {admin?.name || "Super Admin"}
                    </p>
                    <p className="text-[10px] text-blue-400 font-mono uppercase tracking-wider">
                      Master Root
                    </p>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent dark align="end" className="w-56 p-2">
                <DropdownMenuLabel className="text-slate-400 text-xs">
                  Root Master Session
                </DropdownMenuLabel>
                <div className="px-2 py-1 text-xs text-slate-300">
                  <p className="font-semibold text-white">{admin?.name}</p>
                  <p className="text-[11px] text-slate-400 font-mono truncate">
                    {admin?.email}
                  </p>
                  <p className="text-[10px] text-emerald-400 font-mono mt-1 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                    Multi-Tenant Core Online
                  </p>
                </div>
                <DropdownMenuSeparator className="bg-slate-800" />
                <DropdownMenuItem
                  dark
                  onClick={logout}
                  className="text-rose-400 hover:text-rose-300 cursor-pointer text-xs"
                >
                  <LogOut className="w-3.5 h-3.5 mr-2" />
                  Sign Out of Console
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* ========================================================= */}
      {/* MAIN CONTAINER: SIDEBAR + RIGHT CONTENT                   */}
      {/* ========================================================= */}
      <div className="flex-1 flex overflow-hidden">
        {/* ========================================================= */}
        {/* LEFT SIDEBAR NAVIGATION (SUPER ADMIN CONTROL ROOM THEME)  */}
        {/* ========================================================= */}
        <aside
          className={`${
            isSidebarCollapsed ? "w-20" : "w-68"
          } bg-slate-900 border-r border-slate-800 flex flex-col shrink-0 transition-all duration-200 ease-in-out`}
        >
          {/* Top Control Room Card */}
          {!isSidebarCollapsed ? (
            <div className="p-3 mx-3 mt-3 bg-slate-950/70 border border-slate-800/80 rounded-xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Multi-Tenant Control
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 bg-emerald-950/60 px-1.5 py-0.2 rounded-full border border-emerald-800/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  Active
                </span>
              </div>
              <p className="font-bold text-white text-xs truncate mt-1">
                PostgreSQL RLS Engine
              </p>
              <p className="text-[11px] text-blue-400 font-mono mt-0.5">
                Drizzle Pool • 16-Core Live
              </p>
            </div>
          ) : (
            <div className="py-3 flex justify-center border-b border-slate-800">
              <div
                className="w-10 h-10 rounded-xl bg-blue-950 border border-blue-800 text-blue-400 flex items-center justify-center font-bold text-xs"
                title="Super Admin Master Control"
              >
                ROOT
              </div>
            </div>
          )}

          {/* Navigation Items List */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
            {navSections.map((sec, idx) => (
              <div key={idx} className="space-y-1">
                {!isSidebarCollapsed ? (
                  <p className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    {sec.category}
                  </p>
                ) : (
                  <div className="my-2 border-t border-slate-800 mx-2" />
                )}

                {sec.items.map((item) => {
                  const isActive = activeTab === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      title={isSidebarCollapsed ? item.label : undefined}
                      className={`w-full flex items-center ${
                        isSidebarCollapsed ? "justify-center px-2" : "justify-between px-3"
                      } py-2 rounded-lg font-medium transition-all duration-150 ${
                        isActive
                          ? "bg-blue-600 text-white shadow-xs font-semibold"
                          : "text-slate-400 hover:text-white hover:bg-slate-800/80"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? "text-white" : "text-slate-400"
                          }`}
                        />
                        {!isSidebarCollapsed && (
                          <span className="truncate text-xs">{item.label}</span>
                        )}
                      </div>

                      {!isSidebarCollapsed && item.badge && (
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${
                            isActive
                              ? "bg-blue-500 text-white"
                              : "bg-blue-950 text-blue-300 border border-blue-800/60"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}

                      {!isSidebarCollapsed && item.count && (
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                            isActive
                              ? "bg-blue-700 text-white"
                              : "bg-slate-800 text-slate-400 border border-slate-700"
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Sidebar Footer */}
          <div className="p-3 border-t border-slate-800 bg-slate-950/60 text-[11px] text-slate-400 flex items-center justify-between">
            {!isSidebarCollapsed ? (
              <>
                <div>
                  <span className="text-slate-200 block font-semibold">Super Admin v3.2</span>
                  <span className="text-[10px] text-slate-400 font-mono">Multi-Tenant Root</span>
                </div>
                <button
                  onClick={() => setIsSidebarCollapsed(true)}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                  title="Collapse Sidebar"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                onClick={() => setIsSidebarCollapsed(false)}
                className="w-full flex justify-center py-1 text-slate-400 hover:text-white transition-colors"
                title="Expand Sidebar"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </aside>

        {/* ========================================================= */}
        {/* RIGHT MAIN BODY CONTENT AREA                              */}
        {/* ========================================================= */}
        <main className="flex-1 overflow-y-auto p-6 lg:p-8 space-y-6">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">
                {activeTab === "devices"
                  ? "Global Terminal Fleet & Push Listener"
                  : activeTab === "plans"
                  ? "Multi-Tenant Subscription Plans & Limits"
                  : activeTab === "audit"
                  ? "Master System Security & Tenant Audit Trail"
                  : activeTab === "system"
                  ? "Platform Health & Infrastructure Telemetry"
                  : "Client Organizations Management"}
              </h1>
              <p className="text-sm text-slate-400 mt-0.5">
                {activeTab === "devices"
                  ? "Inspect hardware listeners, serial allocations, and Port 4370 TCP streaming."
                  : activeTab === "plans"
                  ? "Configure tier pricing, maximum employee quotas, and multi-branch allocations."
                  : activeTab === "audit"
                  ? "PostgreSQL row-level isolation verification, administrative logins, and suspension logs."
                  : activeTab === "system"
                  ? "Real-time Node.js cluster performance, memory utilization, and Drizzle pool statistics."
                  : "Provision, monitor, and enforce multi-tenant lifecycle rules across all customer companies."}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <Button
                variant="dark"
                size="sm"
                onClick={() => setIsReleaseDeviceModalOpen(true)}
                className="text-xs text-blue-300 border-slate-800 hover:bg-slate-800 flex items-center gap-1.5"
              >
                <Cpu className="w-3.5 h-3.5" />
                Release Device Serial
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsModalOpen(true)}
                className="text-xs bg-blue-600 hover:bg-blue-500 shadow-xs flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Provision New Company
              </Button>
            </div>
          </div>

          {/* ========================================================= */}
          {/* VIEW: CLIENT COMPANIES (MAIN TAB)                         */}
          {/* ========================================================= */}
          {activeTab === "companies" && (
            <>
              {/* 4 Hero Stats Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card variant="dark" className="border-slate-800 p-5">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                        Total Client Companies
                      </span>
                      <span className="text-3xl font-bold text-white">{companies.length}</span>
                    </div>
                    <div className="w-10 h-10 rounded-lg bg-slate-800 text-blue-400 flex items-center justify-center">
                      <Building2 className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 mt-3 flex items-center gap-1">
                    <span className="text-blue-400 font-semibold">{companies.length} Tenants</span> • PostgreSQL RLS Isolated
                  </p>
                </Card>

                <Card variant="dark" className="border-slate-800 p-5">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                        Active Companies
                      </span>
                      <span className="text-3xl font-bold text-emerald-400">{activeCount}</span>
                    </div>
                    <div className="w-10 h-10 rounded-lg bg-emerald-950/50 text-emerald-400 flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-xs text-emerald-400/80 mt-3">Live & Active Tenants</p>
                </Card>

                <Card variant="dark" className="border-slate-800 p-5">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                        Suspended Companies
                      </span>
                      <span className="text-3xl font-bold text-amber-400">{suspendedCount}</span>
                    </div>
                    <div className="w-10 h-10 rounded-lg bg-amber-950/50 text-amber-400 flex items-center justify-center">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-xs text-amber-400/80 mt-3">Sessions auto-revoked via RLS</p>
                </Card>

                <Card variant="dark" className="border-slate-800 p-5">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                        Total Employees Tracked
                      </span>
                      <span className="text-3xl font-bold text-blue-400">{totalEmployees}</span>
                    </div>
                    <div className="w-10 h-10 rounded-lg bg-blue-950/50 text-blue-400 flex items-center justify-center">
                      <Users className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 mt-3">Across all customer organizations</p>
                </Card>
              </div>

              {/* Toolbar & Search */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
                <div className="w-full sm:w-96 relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search by company name or Corporate ID..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="dark"
                    size="sm"
                    onClick={loadCompanies}
                    className="text-xs flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                    Refresh Grid
                  </Button>
                </div>
              </div>

              {/* TanStack Table Powered Companies Data Grid */}
              <DataTable
                dark
                columns={columns}
                data={filteredCompanies}
                pageSize={8}
                emptyMessage="No customer companies found. Click 'Provision New Company' to get started."
              />
            </>
          )}

          {/* ========================================================= */}
          {/* VIEW: GLOBAL TERMINAL HARDWARE FLEET                      */}
          {/* ========================================================= */}
          {activeTab === "devices" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <Card variant="dark" className="border-slate-800 p-5 space-y-3">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-lg bg-blue-950 text-blue-400 flex items-center justify-center">
                        <Cpu className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-white">Bangalore HQ - Gate 01</h4>
                        <p className="text-xs text-slate-400 font-mono">SN: BIO-9921 • 192.168.1.101</p>
                      </div>
                    </div>
                    <Badge variant="success">ONLINE</Badge>
                  </div>
                  <div className="text-xs text-slate-400 space-y-1 pt-2 border-t border-slate-800">
                    <p>Tenant: Mphasis Biometric Global (mphasis-demo)</p>
                    <p>Mode: Face + Fingerprint • Port 4370 TCP</p>
                  </div>
                </Card>

                <Card variant="dark" className="border-slate-800 p-5 space-y-3">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-lg bg-blue-950 text-blue-400 flex items-center justify-center">
                        <Cpu className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-white">Bangalore HQ - Gate 02</h4>
                        <p className="text-xs text-slate-400 font-mono">SN: BIO-9922 • 192.168.1.102</p>
                      </div>
                    </div>
                    <Badge variant="success">ONLINE</Badge>
                  </div>
                  <div className="text-xs text-slate-400 space-y-1 pt-2 border-t border-slate-800">
                    <p>Tenant: Mphasis Biometric Global (mphasis-demo)</p>
                    <p>Mode: Fingerprint + Card • Port 4370 TCP</p>
                  </div>
                </Card>

                <Card variant="dark" className="border-slate-800 p-5 space-y-3">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-lg bg-purple-950 text-purple-400 flex items-center justify-center">
                        <Cpu className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-white">Abu Dhabi Hub - Terminal 01</h4>
                        <p className="text-xs text-slate-400 font-mono">SN: BIO-9924 • 10.20.1.50</p>
                      </div>
                    </div>
                    <Badge variant="success">ONLINE</Badge>
                  </div>
                  <div className="text-xs text-slate-400 space-y-1 pt-2 border-t border-slate-800">
                    <p>Tenant: Mphasis Biometric Global (mphasis-demo)</p>
                    <p>Mode: Face Recognition • Port 4370 TCP</p>
                  </div>
                </Card>
              </div>

              <Card variant="dark" className="border-slate-800 p-6 space-y-4">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                  <h3 className="font-bold text-base text-white flex items-center gap-2">
                    <Radio className="w-4 h-4 text-emerald-400" />
                    Master Push Server Port 4370 Listener
                  </h3>
                  <Badge variant="success">TCP Listener Active</Badge>
                </div>
                <p className="text-xs text-slate-400">
                  The Node.js Push daemon listens for incoming TCP telemetry packets on port 4370. Devices authenticate via their registered Serial Number, matching the tenant company in PostgreSQL before biometric log ingestion.
                </p>
              </Card>
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW: SUBSCRIPTION PLANS & TIERS                          */}
          {/* ========================================================= */}
          {activeTab === "plans" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card variant="dark" className="border-slate-800 p-6 space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-lg text-white">STARTER</h3>
                    <p className="text-xs text-slate-400">Small business & single branch</p>
                  </div>
                  <Badge variant="info">Tier 1</Badge>
                </div>
                <div className="text-2xl font-bold text-white">$49 <span className="text-xs text-slate-400 font-normal">/ month</span></div>
                <ul className="text-xs text-slate-300 space-y-2 py-3 border-y border-slate-800">
                  <li>• Max 1 Branch</li>
                  <li>• Up to 50 Employees</li>
                  <li>• Up to 2 Biometric Terminals</li>
                  <li>• Daily Attendance Reports</li>
                </ul>
                <Button variant="dark" size="sm" className="w-full text-xs">Edit Plan Limits</Button>
              </Card>

              <Card variant="dark" className="border-blue-600/60 p-6 space-y-4 bg-blue-950/20">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-lg text-white">PRO (Default)</h3>
                    <p className="text-xs text-slate-400">Multi-branch enterprise</p>
                  </div>
                  <Badge variant="info">Popular</Badge>
                </div>
                <div className="text-2xl font-bold text-white">$149 <span className="text-xs text-slate-400 font-normal">/ month</span></div>
                <ul className="text-xs text-slate-300 space-y-2 py-3 border-y border-slate-800">
                  <li>• Up to 10 Branches</li>
                  <li>• Up to 500 Employees</li>
                  <li>• Up to 15 Biometric Terminals</li>
                  <li>• Real-time Push Telemetry (Port 4370)</li>
                </ul>
                <Button variant="primary" size="sm" className="w-full text-xs">Edit Plan Limits</Button>
              </Card>

              <Card variant="dark" className="border-slate-800 p-6 space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-lg text-white">ENTERPRISE</h3>
                    <p className="text-xs text-slate-400">Unlimited global deployments</p>
                  </div>
                  <Badge variant="success">Unlimited</Badge>
                </div>
                <div className="text-2xl font-bold text-white">Custom <span className="text-xs text-slate-400 font-normal">quote</span></div>
                <ul className="text-xs text-slate-300 space-y-2 py-3 border-y border-slate-800">
                  <li>• Unlimited Branches</li>
                  <li>• Unlimited Employees</li>
                  <li>• Unlimited Terminals</li>
                  <li>• Dedicated PostgreSQL Schema & Priority SLA</li>
                </ul>
                <Button variant="dark" size="sm" className="w-full text-xs">Edit Plan Limits</Button>
              </Card>
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW: MASTER AUDIT LOGS                                   */}
          {/* ========================================================= */}
          {activeTab === "audit" && (
            <Card variant="dark" className="border-slate-800 p-0 overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/60">
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  System Security & Tenant Audit Trail
                </h3>
                <Badge variant="success">RLS Enforced</Badge>
              </div>
              <div className="divide-y divide-slate-800 text-xs">
                <div className="p-4 flex justify-between items-center hover:bg-slate-900/40">
                  <div>
                    <p className="font-semibold text-slate-200">Organization Initialized: Mphasis Biometric Global</p>
                    <p className="text-[11px] text-slate-400 font-mono">Slug: mphasis-demo • Bangalore HQ & Abu Dhabi Hub</p>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">Seed Script Verified</span>
                </div>
                <div className="p-4 flex justify-between items-center hover:bg-slate-900/40">
                  <div>
                    <p className="font-semibold text-slate-200">Super Administrator Sign-in Verified</p>
                    <p className="text-[11px] text-slate-400 font-mono">superadmin@mphasis.com • Signed JWT 24h</p>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-400">SUCCESS</span>
                </div>
                <div className="p-4 flex justify-between items-center hover:bg-slate-900/40">
                  <div>
                    <p className="font-semibold text-slate-200">PostgreSQL Schema Migrations Synchronized</p>
                    <p className="text-[11px] text-slate-400 font-mono">drizzle/0000_massive_firebird.sql • 0 errors</p>
                  </div>
                  <span className="text-[11px] font-mono text-blue-400">APPLIED</span>
                </div>
              </div>
            </Card>
          )}

          {/* ========================================================= */}
          {/* VIEW: SYSTEM TELEMETRY                                    */}
          {/* ========================================================= */}
          {activeTab === "system" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card variant="dark" className="border-slate-800 p-5 space-y-3">
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <Server className="w-4 h-4 text-blue-400" />
                  NestJS Backend API Cluster
                </h3>
                <div className="space-y-2 text-xs text-slate-300">
                  <p className="flex justify-between">
                    <span className="text-slate-400">Runtime:</span>
                    <span className="font-mono">Node.js v22.15.0</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-slate-400">Port:</span>
                    <span className="font-mono">4000 (REST + Swagger)</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-slate-400">Push Listener Port:</span>
                    <span className="font-mono text-emerald-400">4370 TCP (Push SDK)</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-slate-400">Swagger Docs:</span>
                    <span className="font-mono text-blue-400">/api/docs</span>
                  </p>
                </div>
              </Card>

              <Card variant="dark" className="border-slate-800 p-5 space-y-3">
                <h3 className="font-bold text-sm text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-emerald-400" />
                  PostgreSQL 16 Connection Pool
                </h3>
                <div className="space-y-2 text-xs text-slate-300">
                  <p className="flex justify-between">
                    <span className="text-slate-400">Engine:</span>
                    <span className="font-mono">PostgreSQL 16.1 (Alpine)</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-slate-400">ORM:</span>
                    <span className="font-mono">Drizzle ORM v0.45.1</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-slate-400">Connection:</span>
                    <span className="font-mono text-emerald-400">Host localhost:5432 (biometric)</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-slate-400">Isolation:</span>
                    <span className="font-mono text-blue-400">Tenant organization_id Indexing</span>
                  </p>
                </div>
              </Card>
            </div>
          )}
        </main>
      </div>

      {/* ========================================================= */}
      {/* RADIX UI DIALOG: PROVISION NEW COMPANY MODAL              */}
      {/* ========================================================= */}
      <CreateCompanyModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => {
          toast.success("New company provisioned successfully with default rules & initial admin.");
          loadCompanies();
        }}
      />

      {/* ========================================================= */}
      {/* RADIX UI DIALOG: RELEASE DEVICE SERIAL NUMBER             */}
      {/* Replaces window.prompt with accessible Radix UI Dialog    */}
      {/* ========================================================= */}
      <Dialog open={isReleaseDeviceModalOpen} onOpenChange={setIsReleaseDeviceModalOpen}>
        <DialogContent dark className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-white text-lg font-bold flex items-center gap-2">
              <Cpu className="w-5 h-5 text-blue-400" />
              Release Hardware Terminal Serial
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              Unbind a biometric hardware terminal from its current tenant so it can be reallocated to another branch or client organization.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleReleaseDeviceSubmit} className="space-y-4 pt-2">
            <Input
              dark
              label="Device Serial Number"
              placeholder="e.g. BIO-9921 or BIO-9924"
              value={releaseSerialInput}
              onChange={(e) => setReleaseSerialInput(e.target.value)}
              required
              className="font-mono"
            />

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <Button
                variant="dark"
                size="sm"
                type="button"
                onClick={() => setIsReleaseDeviceModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                type="submit"
                disabled={isReleasing || !releaseSerialInput.trim()}
                className="bg-blue-600 hover:bg-blue-500 text-white"
              >
                {isReleasing ? "Releasing..." : "Release Device"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
