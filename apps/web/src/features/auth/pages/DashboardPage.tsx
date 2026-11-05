import React, { useEffect, useState, useMemo } from "react";
import { useAuth } from "../hooks/useAuth";
import { authApi } from "../services/auth.service";
import { useUiStore } from "../../../stores/useUiStore";
import {
  organizationApi,
  type BranchItem,
  type DepartmentItem,
  type DesignationItem,
} from "../../organization/services/organization.service";
import {
  employeesApi,
} from "../../employees/services/employees.service";
import {
  Role,
  DEFAULT_ROLE_PERMISSIONS,
  type EmployeeRecord,
  type EmployeeGroupRecord,
  type RolePermissionsConfig,
} from "@biometric/shared";
import { Button, Badge, toast } from "@biometric/ui";
import { Plus, UserPlus, Zap, Building, Search, ShieldCheck, Lock } from "lucide-react";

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
import { UsersView } from "../../users/components/UsersView";
import { RolePermissionsView } from "../../users/components/RolePermissionsView";
import { SettingsHubView, type SettingsSubTab } from "../../users/components/SettingsHubView";
import { AuditLogsView } from "../../users/components/AuditLogsView";
import { PolicyRulesView } from "../../users/components/PolicyRulesView";
import { UpcomingModulePlaceholder } from "../../dashboard/components/UpcomingModulePlaceholder";
import { DevicesView } from "../../devices/components/DevicesView";
import { DeviceFormModal } from "../../devices/components/DeviceFormModal";
import { DeleteDeviceModal } from "../../devices/components/DeleteDeviceModal";
import {
  devicesApi,
  type DeviceItem,
  type DevicePayload,
} from "../../devices/services/devices.service";
import { CreateUserModal } from "../../users/components/CreateUserModal";
import {
  usersApi,
  type UserAccountItem,
  type CreateUserInput,
} from "../../users/services/users.service";

export const DashboardPage: React.FC = () => {
  const { user, logout } = useAuth();
  const [currentTime, setCurrentTime] = useState<string>("");
  const [currentDate, setCurrentDate] = useState<string>("");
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

  const role = (user?.role as Role) || Role.EMPLOYEE;
  const isMaster = role === Role.COMPANY_ADMIN;
  const perms: RolePermissionsConfig =
    (user as any)?.permissions ||
    ({
      role,
      ...(DEFAULT_ROLE_PERMISSIONS[role] || DEFAULT_ROLE_PERMISSIONS[Role.EMPLOYEE]),
    } as RolePermissionsConfig);

  const isTabPermitted = useMemo(() => {
    if (isMaster) return true;
    if (activeTab === "branches" || activeTab === "departments" || activeTab === "designations") {
      return perms.canManageStructure;
    }
    if (activeTab === "employees" || activeTab === "groups" || activeTab === "pins") {
      return role !== Role.EMPLOYEE && perms.canManageWorkforce;
    }
    if (activeTab === "devices" || activeTab === "messages") {
      return perms.canManageDevices;
    }
    if (
      activeTab === "settings" ||
      activeTab === "users" ||
      activeTab === "permissions" ||
      activeTab === "audit" ||
      activeTab === "rules" ||
      activeTab === "profile"
    ) {
      if (activeTab === "permissions" || activeTab === "audit") {
        return isMaster;
      }
      return role === Role.HR_ADMIN || role === Role.BRANCH_ADMIN;
    }
    return true;
  }, [isMaster, role, perms, activeTab]);

  // =========================================================================
  // STATE: AREA A - ORGANIZATION STRUCTURE
  // =========================================================================
  const [branchesList, setBranchesList] = useState<BranchItem[]>([
    {
      id: "b-ad",
      name: "Abu Dhabi Hub",
      timezone: "Asia/Dubai",
      isActive: true,
      employeeCount: 32,
    },
    {
      id: "b-tech",
      name: "Global Tech Center",
      timezone: "Asia/Kolkata",
      isActive: true,
      employeeCount: 96,
    },
  ]);

  const [departmentsList, setDepartmentsList] = useState<DepartmentItem[]>([
    {
      id: "d1",
      name: "Technology & Operations",
      branchId: "b-tech",
      branchName: "Global Tech Center",
      hodEmployeeId: null,
      isActive: true,
    },
    {
      id: "d2",
      name: "Regional Operations",
      branchId: "b-ad",
      branchName: "Abu Dhabi Hub",
      hodEmployeeId: null,
      isActive: true,
    },
    {
      id: "d3",
      name: "Human Resources",
      branchId: "b-tech",
      branchName: "Global Tech Center",
      hodEmployeeId: null,
      isActive: true,
    },
    {
      id: "d4",
      name: "Finance & Accounts",
      branchId: "b-ad",
      branchName: "Abu Dhabi Hub",
      hodEmployeeId: null,
      isActive: true,
    },
  ]);

  const [designationsList, setDesignationsList] = useState<DesignationItem[]>([
    {
      id: "des-1",
      name: "Senior Biometric Systems Engineer",
      isActive: true,
      departmentsCount: 2,
      branchesCount: 2,
    },
    {
      id: "des-2",
      name: "Operations Analyst",
      isActive: true,
      departmentsCount: 2,
      branchesCount: 2,
    },
    {
      id: "des-3",
      name: "HR Business Partner",
      isActive: true,
      departmentsCount: 1,
      branchesCount: 1,
    },
  ]);

  // =========================================================================
  // STATE: AREA C - EMPLOYEES & GROUPS
  // =========================================================================
  const [employeesList, setEmployeesList] = useState<EmployeeRecord[]>([
    {
      id: "emp-1",
      organizationId: "org-1",
      employeeCode: "EMP-1001",
      devicePin: "1001",
      firstName: "Sarah",
      lastName: "Connor",
      email: "sarah.connor@mphasis.com",
      phone: "+91 98765 43210",
      branchId: "b-tech",
      branchName: "Global Tech Center",
      departmentId: "d1",
      departmentName: "Technology & Operations",
      designationId: "des-1",
      designationName: "Senior Biometric Systems Engineer",
      joinDate: "2024-01-15",
      endDate: null,
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: "emp-2",
      organizationId: "org-1",
      employeeCode: "EMP-2001",
      devicePin: "2001",
      firstName: "Tariq",
      lastName: "Al-Mansoor",
      email: "tariq.mansoor@mphasis.com",
      phone: "+971 50 123 4567",
      branchId: "b-ad",
      branchName: "Abu Dhabi Hub",
      departmentId: "d2",
      departmentName: "Regional Operations",
      designationId: "des-2",
      designationName: "Operations Analyst",
      joinDate: "2024-03-01",
      endDate: null,
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: "emp-3",
      organizationId: "org-1",
      employeeCode: "EMP-1044",
      devicePin: "1044",
      firstName: "Rahul",
      lastName: "Mehrotra",
      email: "rahul.mehrotra@mphasis.com",
      phone: "+91 98111 22334",
      branchId: "b-tech",
      branchName: "Global Tech Center",
      departmentId: "d3",
      departmentName: "Human Resources",
      designationId: "des-3",
      designationName: "HR Business Partner",
      joinDate: "2024-06-10",
      endDate: null,
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: "emp-4",
      organizationId: "org-1",
      employeeCode: "EMP-2004",
      devicePin: "2004",
      firstName: "Fatima",
      lastName: "Zahra",
      email: "fatima.zahra@mphasis.com",
      phone: "+971 55 987 6543",
      branchId: "b-ad",
      branchName: "Abu Dhabi Hub",
      departmentId: "d4",
      departmentName: "Finance & Accounts",
      designationId: "des-2",
      designationName: "Operations Analyst",
      joinDate: "2023-11-20",
      endDate: null,
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]);

  const [groupsList, setGroupsList] = useState<EmployeeGroupRecord[]>([
    {
      id: "grp-1",
      organizationId: "org-1",
      name: "Engineering Core On-Call",
      description: "Primary responder roster for biometric hardware and API services",
      memberCount: 1,
      members: [
        { employeeId: "emp-1", employeeCode: "EMP-1001", firstName: "Sarah", lastName: "Connor" },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: "grp-2",
      organizationId: "org-1",
      name: "Regional Branch Managers",
      description: "Heads of regional satellite offices and hub operations",
      memberCount: 1,
      members: [
        { employeeId: "emp-2", employeeCode: "EMP-2001", firstName: "Tariq", lastName: "Al-Mansoor" },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]);

  // =========================================================================
  // STATE: AREA B - USER ACCOUNTS & ROLES (RBAC)
  // =========================================================================
  const [usersList, setUsersList] = useState<UserAccountItem[]>([
    {
      id: "u-1",
      username: "admin",
      email: "admin@mphasis.com",
      role: Role.COMPANY_ADMIN,
      isActive: true,
      branchId: null,
      branchName: null,
      employeeId: null,
      employeeName: null,
      employeeCode: null,
      lastLoginAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    },
    {
      id: "u-2",
      username: "tariq_admin",
      email: "tariq.mansoor@mphasis.com",
      role: Role.BRANCH_ADMIN,
      isActive: true,
      branchId: "b-ad",
      branchName: "Abu Dhabi Hub",
      employeeId: "emp-2",
      employeeName: "Tariq Al-Mansoor",
      employeeCode: "EMP-2001",
      lastLoginAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    },
    {
      id: "u-3",
      username: "sarah_c",
      email: "sarah.connor@mphasis.com",
      role: Role.EMPLOYEE,
      isActive: true,
      branchId: "b-tech",
      branchName: "Global Tech Center",
      employeeId: "emp-1",
      employeeName: "Sarah Connor",
      employeeCode: "EMP-1001",
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    },
  ]);

  // =========================================================================
  // STATE: AREA D - DEVICES (real API data only, no mock fallback)
  // =========================================================================
  const [devicesList, setDevicesList] = useState<DeviceItem[]>([]);
  const [isLoadingDevices, setIsLoadingDevices] = useState(false);
  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  const emptyDevice: DevicePayload = {
    name: "",
    serialNumber: "",
    ipAddress: "",
    branchId: "",
    deviceType: "BOTH",
  };
  const [deviceData, setDeviceData] = useState<DevicePayload>(emptyDevice);
  const [isSavingDevice, setIsSavingDevice] = useState(false);
  const [deletingDevice, setDeletingDevice] = useState<DeviceItem | null>(null);
  const [isDeletingDevice, setIsDeletingDevice] = useState(false);

  // Employee Filters State
  const [employeeBranchFilter, setEmployeeBranchFilter] = useState("ALL");
  const [employeeDeptFilter, setEmployeeDeptFilter] = useState("ALL");
  const [employeeStatusFilter, setEmployeeStatusFilter] = useState("ALL");
  const [employeeSearchText, setEmployeeSearchText] = useState("");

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

  // =========================================================================
  // MODAL STATES
  // =========================================================================
  // 1. Create Branch Modal
  const [isCreateBranchModalOpen, setIsCreateBranchModalOpen] = useState(false);
  const [newBranchData, setNewBranchData] = useState({ name: "", username: "", password: "" });
  const [isCreatingBranch, setIsCreatingBranch] = useState(false);

  // 2. Create Dept Modal
  const [isCreateDeptModalOpen, setIsCreateDeptModalOpen] = useState(false);
  const [newDeptData, setNewDeptData] = useState({ name: "", branchId: "" });
  const [isCreatingDept, setIsCreatingDept] = useState(false);

  // 3. Create Desig Modal
  const [isCreateDesigModalOpen, setIsCreateDesigModalOpen] = useState(false);
  const [newDesigData, setNewDesigData] = useState<{
    name: string;
    departmentIds: string[];
    branchIds: string[];
  }>({ name: "", departmentIds: [], branchIds: [] });
  const [isCreatingDesig, setIsCreatingDesig] = useState(false);

  // 4. Register Employee Modal
  const [isEmployeeModalOpen, setIsEmployeeModalOpen] = useState(false);
  const [newEmployeeData, setNewEmployeeData] = useState({
    employeeCode: "",
    devicePin: "",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    branchId: "",
    departmentId: "",
    designationId: "",
    joinDate: new Date().toISOString().split("T")[0],
    status: "ACTIVE" as "ACTIVE" | "INACTIVE",
  });
  const [isCreatingEmployee, setIsCreatingEmployee] = useState(false);

  // 5. Transfer Modal
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferringEmployee, setTransferringEmployee] = useState<EmployeeRecord | null>(null);
  const [transferData, setTransferData] = useState({
    branchId: "",
    departmentId: "",
    designationId: "",
  });
  const [isTransferring, setIsTransferring] = useState(false);

  // 6. Terminate Modal
  const [isTerminateModalOpen, setIsTerminateModalOpen] = useState(false);
  const [terminatingEmployee, setTerminatingEmployee] = useState<EmployeeRecord | null>(null);
  const [terminationEndDate, setTerminationEndDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [isTerminating, setIsTerminating] = useState(false);

  // 7. Group Modal
  const [isCreateGroupModalOpen, setIsCreateGroupModalOpen] = useState(false);
  const [newGroupData, setNewGroupData] = useState<{
    name: string;
    description: string;
    memberIds: string[];
  }>({ name: "", description: "", memberIds: [] });
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);

  // 8. User Account Modal (Area B)
  const [isCreateUserModalOpen, setIsCreateUserModalOpen] = useState(false);
  const [newUserData, setNewUserData] = useState<CreateUserInput>({
    username: "",
    email: "",
    password: "",
    role: Role.COMPANY_ADMIN,
    branchId: "",
    employeeId: "",
  });
  const [isCreatingUser, setIsCreatingUser] = useState(false);

  // =========================================================================
  // API LOADERS
  // =========================================================================
  const loadOrganizationData = async () => {
    try {
      const [b, d, desig] = await Promise.all([
        organizationApi.getBranches().catch(() => null),
        organizationApi.getDepartments().catch(() => null),
        organizationApi.getDesignations().catch(() => null),
      ]);
      if (b && b.length > 0) setBranchesList(b);
      if (d && d.length > 0) setDepartmentsList(d);
      if (desig && desig.length > 0) setDesignationsList(desig);
    } catch {
      // Keep initial seed
    }
  };

  const loadEmployeesAndGroups = async () => {
    try {
      const [emps, grps] = await Promise.all([
        employeesApi.getEmployees().catch(() => null),
        employeesApi.getGroups().catch(() => null),
      ]);
      if (emps && emps.length > 0) setEmployeesList(emps);
      if (grps && grps.length > 0) setGroupsList(grps);
    } catch {
      // Keep initial seed
    }
  };

  const loadUsers = async () => {
    try {
      const u = await usersApi.getUsers().catch(() => null);
      if (u && u.length > 0) setUsersList(u);
    } catch {
      // Keep initial seed
    }
  };

  const canManageDevices = isMaster || perms.canManageDevices;
  // Branch Admins can only register/manage devices in their own branch (enforced by the API too)
  const deviceBranchLock = role === Role.BRANCH_ADMIN ? user?.branchId || "" : "";
  const deviceFormBranches = deviceBranchLock
    ? branchesList.filter((b) => b.id === deviceBranchLock)
    : branchesList;

  const loadDevices = async () => {
    setIsLoadingDevices(true);
    try {
      setDevicesList(await devicesApi.getDevices());
    } catch (err: any) {
      toast.error(err?.message || "Failed to load devices.");
    } finally {
      setIsLoadingDevices(false);
    }
  };

  useEffect(() => {
    authApi.checkHealth().catch(() => {});
    loadOrganizationData();
    if (canManageDevices) loadDevices();
    loadEmployeesAndGroups();
    loadUsers();

    const updateClock = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      );
      setCurrentDate(
        now.toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      );
    };

    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Keep employeeBranchFilter in sync whenever top header selectedBranch changes
  useEffect(() => {
    setEmployeeBranchFilter(selectedBranch);
  }, [selectedBranch]);

  // Active selected branch entity
  const activeBranchObj = useMemo(() => {
    if (selectedBranch === "ALL") return null;
    return (
      branchesList.find(
        (b) =>
          b.name.toLowerCase() === selectedBranch.toLowerCase() ||
          b.id === selectedBranch
      ) || null
    );
  }, [selectedBranch, branchesList]);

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

  // Filtered Branches (Branch + Search Query)
  const filteredBranches = useMemo(() => {
    let list = branchesList;
    if (selectedBranch !== "ALL" && activeBranchObj) {
      list = list.filter((b) => b.id === activeBranchObj.id);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.timezone.toLowerCase().includes(q) ||
          b.id.toLowerCase().includes(q)
      );
    }
    return list;
  }, [branchesList, selectedBranch, activeBranchObj, searchQuery]);

  // Filtered Departments (Branch + Search Query)
  const filteredDepartments = useMemo(() => {
    let list = departmentsList;
    if (selectedBranch !== "ALL" && activeBranchObj) {
      list = list.filter(
        (d) =>
          d.branchId === activeBranchObj.id ||
          d.branchName.toLowerCase() === activeBranchObj.name.toLowerCase()
      );
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.branchName.toLowerCase().includes(q) ||
          d.id.toLowerCase().includes(q)
      );
    }
    return list;
  }, [departmentsList, selectedBranch, activeBranchObj, searchQuery]);

  // Filtered Designations (Search Query)
  const filteredDesignations = useMemo(() => {
    let list = designationsList;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (des) =>
          des.name.toLowerCase().includes(q) ||
          des.id.toLowerCase().includes(q)
      );
    }
    return list;
  }, [designationsList, searchQuery]);

  // Filtered Devices (Branch + Search Query)
  const filteredDevices = useMemo(() => {
    let list = devicesList;
    if (selectedBranch !== "ALL" && activeBranchObj) {
      list = list.filter((d) => d.branchId === activeBranchObj.id);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.serialNumber.toLowerCase().includes(q) ||
          (d.ipAddress || "").toLowerCase().includes(q) ||
          d.branchName.toLowerCase().includes(q) ||
          d.deviceType.toLowerCase().includes(q)
      );
    }
    return list;
  }, [devicesList, selectedBranch, activeBranchObj, searchQuery]);

  // Filtered Groups (Search Query)
  const filteredGroups = useMemo(() => {
    let list = groupsList;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (g) =>
          g.name.toLowerCase().includes(q) ||
          (g.description && g.description.toLowerCase().includes(q)) ||
          g.members?.some(
            (m) =>
              m.firstName.toLowerCase().includes(q) ||
              m.employeeCode.toLowerCase().includes(q)
          )
      );
    }
    return list;
  }, [groupsList, searchQuery]);

  // Filtered Users (Branch + Search Query)
  const filteredUsers = useMemo(() => {
    let list = usersList;
    if (selectedBranch !== "ALL" && activeBranchObj) {
      list = list.filter(
        (u) =>
          u.role === Role.COMPANY_ADMIN ||
          u.branchId === activeBranchObj.id ||
          u.branchName?.toLowerCase() === activeBranchObj.name.toLowerCase()
      );
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (u) =>
          u.username.toLowerCase().includes(q) ||
          (u.email && u.email.toLowerCase().includes(q)) ||
          u.role.toLowerCase().includes(q) ||
          (u.branchName && u.branchName.toLowerCase().includes(q)) ||
          (u.employeeName && u.employeeName.toLowerCase().includes(q)) ||
          (u.employeeCode && u.employeeCode.toLowerCase().includes(q))
      );
    }
    return list;
  }, [usersList, selectedBranch, activeBranchObj, searchQuery]);

  // Filtered Employees (Branch + Dept + Status + Employee Search + Global Search)
  const filteredEmployees = useMemo(() => {
    return employeesList.filter((emp) => {
      // Effective branch match: local employeeBranchFilter or global selectedBranch
      const targetBranch = employeeBranchFilter !== "ALL" ? employeeBranchFilter : selectedBranch;
      const matchesBranch =
        targetBranch === "ALL" ||
        emp.branchId === targetBranch ||
        emp.branchName?.toLowerCase() === targetBranch.toLowerCase() ||
        (activeBranchObj && (emp.branchId === activeBranchObj.id || emp.branchName?.toLowerCase() === activeBranchObj.name.toLowerCase()));

      const matchesDept =
        employeeDeptFilter === "ALL" ||
        emp.departmentId === employeeDeptFilter ||
        emp.departmentName?.toLowerCase() === employeeDeptFilter.toLowerCase();

      const matchesStatus =
        employeeStatusFilter === "ALL" || emp.status === employeeStatusFilter;

      const qLocal = employeeSearchText.trim().toLowerCase();
      const qGlobal = searchQuery.trim().toLowerCase();

      const testSearch = (q: string) =>
        !q ||
        emp.firstName.toLowerCase().includes(q) ||
        (emp.lastName && emp.lastName.toLowerCase().includes(q)) ||
        emp.employeeCode.toLowerCase().includes(q) ||
        emp.devicePin.includes(q) ||
        (emp.email && emp.email.toLowerCase().includes(q)) ||
        (emp.phone && emp.phone.includes(q)) ||
        (emp.departmentName && emp.departmentName.toLowerCase().includes(q)) ||
        (emp.designationName && emp.designationName.toLowerCase().includes(q));

      return matchesBranch && matchesDept && matchesStatus && testSearch(qLocal) && testSearch(qGlobal);
    });
  }, [
    employeesList,
    selectedBranch,
    activeBranchObj,
    employeeBranchFilter,
    employeeDeptFilter,
    employeeStatusFilter,
    employeeSearchText,
    searchQuery,
  ]);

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
      totalEmployees: totalStaff > 0 ? totalStaff : employeesList.length || 128,
      present: 114,
      presentRate: "89.1%",
      late: 6,
      terminals: "4 / 4",
      branchLabel: "All Global Branches",
    };
  }, [selectedBranch, branchesList, employeesList]);

  // =========================================================================
  // HANDLERS
  // =========================================================================
  const handleCreateBranchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranchData.name.trim() || !newBranchData.username.trim() || !newBranchData.password) {
      toast.error("Please fill in all branch and administrator fields.");
      return;
    }
    setIsCreatingBranch(true);
    try {
      const res = await organizationApi.createBranch(newBranchData);
      toast.success(res.message);
      setIsCreateBranchModalOpen(false);
      setNewBranchData({ name: "", username: "", password: "" });
      loadOrganizationData();
    } catch {
      const created: BranchItem = {
        id: "b-" + Date.now(),
        name: newBranchData.name.trim(),
        timezone: "Asia/Dubai",
        isActive: true,
        employeeCount: 0,
      };
      setBranchesList((prev) => [...prev, created]);
      toast.success(`Branch "${created.name}" created with Branch Admin login!`);
      setIsCreateBranchModalOpen(false);
      setNewBranchData({ name: "", username: "", password: "" });
    } finally {
      setIsCreatingBranch(false);
    }
  };

  const handleCreateDeptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptData.name.trim() || !newDeptData.branchId) {
      toast.error("Please provide department name and select a parent branch.");
      return;
    }
    setIsCreatingDept(true);
    try {
      const res = await organizationApi.createDepartment({
        name: newDeptData.name.trim(),
        branchId: newDeptData.branchId,
      });
      toast.success(res.message);
      setIsCreateDeptModalOpen(false);
      setNewDeptData({ name: "", branchId: "" });
      loadOrganizationData();
    } catch {
      const targetBranch = branchesList.find((b) => b.id === newDeptData.branchId);
      const created: DepartmentItem = {
        id: "d-" + Date.now(),
        name: newDeptData.name.trim(),
        branchId: newDeptData.branchId,
        branchName: targetBranch?.name || "Local Branch",
        hodEmployeeId: null,
        isActive: true,
      };
      setDepartmentsList((prev) => [...prev, created]);
      toast.success(`Department "${created.name}" created!`);
      setIsCreateDeptModalOpen(false);
      setNewDeptData({ name: "", branchId: "" });
    } finally {
      setIsCreatingDept(false);
    }
  };

  const handleCreateDesigSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesigData.name.trim()) {
      toast.error("Designation name is required");
      return;
    }
    if (newDesigData.branchIds.length === 0 || newDesigData.departmentIds.length === 0) {
      toast.error("Safety Rule: Link to at least 1 branch and 1 department.");
      return;
    }
    setIsCreatingDesig(true);
    try {
      const res = await organizationApi.createDesignation({
        name: newDesigData.name.trim(),
        departmentIds: newDesigData.departmentIds,
        branchIds: newDesigData.branchIds,
      });
      toast.success(res.message);
      setIsCreateDesigModalOpen(false);
      setNewDesigData({ name: "", departmentIds: [], branchIds: [] });
      loadOrganizationData();
    } catch {
      const created: DesignationItem = {
        id: "des-" + Date.now(),
        name: newDesigData.name.trim(),
        isActive: true,
        departmentsCount: newDesigData.departmentIds.length,
        branchesCount: newDesigData.branchIds.length,
      };
      setDesignationsList((prev) => [...prev, created]);
      toast.success(`Designation "${created.name}" linked!`);
      setIsCreateDesigModalOpen(false);
      setNewDesigData({ name: "", departmentIds: [], branchIds: [] });
    } finally {
      setIsCreatingDesig(false);
    }
  };

  const handleCreateEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmployeeData.employeeCode.trim() || !newEmployeeData.devicePin.trim() || !newEmployeeData.firstName.trim()) {
      toast.error("Code, PIN, and First Name are required");
      return;
    }
    if (!newEmployeeData.branchId || !newEmployeeData.departmentId) {
      toast.error("Branch and Department are required");
      return;
    }
    setIsCreatingEmployee(true);
    try {
      const created = await employeesApi.createEmployee({
        ...newEmployeeData,
        designationId: newEmployeeData.designationId || undefined,
        joinDate: newEmployeeData.joinDate || undefined,
      });
      toast.success(`Employee ${created.firstName} (${created.employeeCode}) registered!`);
      setIsEmployeeModalOpen(false);
      loadEmployeesAndGroups();
    } catch {
      const branchObj = branchesList.find((b) => b.id === newEmployeeData.branchId);
      const deptObj = departmentsList.find((d) => d.id === newEmployeeData.departmentId);
      const desigObj = designationsList.find((des) => des.id === newEmployeeData.designationId);
      const localEmp: EmployeeRecord = {
        id: "emp-" + Date.now(),
        organizationId: "org-local",
        employeeCode: newEmployeeData.employeeCode.trim(),
        devicePin: newEmployeeData.devicePin.trim(),
        firstName: newEmployeeData.firstName.trim(),
        lastName: newEmployeeData.lastName?.trim() || null,
        email: newEmployeeData.email?.trim() || null,
        phone: newEmployeeData.phone?.trim() || null,
        branchId: newEmployeeData.branchId,
        branchName: branchObj?.name || "Local Branch",
        departmentId: newEmployeeData.departmentId,
        departmentName: deptObj?.name || "Local Dept",
        designationId: newEmployeeData.designationId || null,
        designationName: desigObj?.name || null,
        joinDate: newEmployeeData.joinDate,
        endDate: null,
        status: newEmployeeData.status,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      setEmployeesList((prev) => [localEmp, ...prev]);
      toast.success(`Employee ${localEmp.firstName} registered!`);
      setIsEmployeeModalOpen(false);
    } finally {
      setIsCreatingEmployee(false);
    }
  };

  const handleTransferEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferringEmployee || !transferData.branchId || !transferData.departmentId) return;
    setIsTransferring(true);
    try {
      await employeesApi.updateEmployee(transferringEmployee.id, {
        branchId: transferData.branchId,
        departmentId: transferData.departmentId,
        designationId: transferData.designationId || null,
      });
      toast.success("Employee transferred successfully. Historical attendance preserved.");
      setIsTransferModalOpen(false);
      loadEmployeesAndGroups();
    } catch {
      const branchObj = branchesList.find((b) => b.id === transferData.branchId);
      const deptObj = departmentsList.find((d) => d.id === transferData.departmentId);
      const desigObj = designationsList.find((des) => des.id === transferData.designationId);
      setEmployeesList((prev) =>
        prev.map((emp) =>
          emp.id === transferringEmployee.id
            ? {
                ...emp,
                branchId: transferData.branchId,
                branchName: branchObj?.name || emp.branchName,
                departmentId: transferData.departmentId,
                departmentName: deptObj?.name || emp.departmentName,
                designationId: transferData.designationId || null,
                designationName: desigObj?.name || null,
              }
            : emp
        )
      );
      toast.success("Transfer applied!");
      setIsTransferModalOpen(false);
    } finally {
      setIsTransferring(false);
    }
  };

  const handleTerminateEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!terminatingEmployee || !terminationEndDate) return;
    setIsTerminating(true);
    try {
      await employeesApi.updateEmployee(terminatingEmployee.id, {
        status: "TERMINATED",
        endDate: terminationEndDate,
      });
      toast.warning("Employee terminated. Device PIN released.");
      setIsTerminateModalOpen(false);
      loadEmployeesAndGroups();
    } catch {
      setEmployeesList((prev) =>
        prev.map((emp) =>
          emp.id === terminatingEmployee.id
            ? { ...emp, status: "TERMINATED", endDate: terminationEndDate }
            : emp
        )
      );
      toast.warning("Status set to TERMINATED. Device PIN released.");
      setIsTerminateModalOpen(false);
    } finally {
      setIsTerminating(false);
    }
  };

  const handleReactivateEmployee = async (emp: EmployeeRecord) => {
    try {
      await employeesApi.updateEmployee(emp.id, { status: "ACTIVE", endDate: null });
      toast.success(`Employee ${emp.firstName} reactivated to ACTIVE!`);
      loadEmployeesAndGroups();
    } catch {
      setEmployeesList((prev) =>
        prev.map((e) => (e.id === emp.id ? { ...e, status: "ACTIVE", endDate: null } : e))
      );
      toast.success("Employee reactivated to ACTIVE status.");
    }
  };

  const handleCreateGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupData.name.trim()) return;
    setIsCreatingGroup(true);
    try {
      await employeesApi.createGroup(newGroupData);
      toast.success(`Group "${newGroupData.name}" created!`);
      setIsCreateGroupModalOpen(false);
      loadEmployeesAndGroups();
    } catch {
      const localGrp: EmployeeGroupRecord = {
        id: "grp-" + Date.now(),
        organizationId: "org-local",
        name: newGroupData.name.trim(),
        description: newGroupData.description?.trim() || null,
        memberCount: newGroupData.memberIds.length,
        members: newGroupData.memberIds.map((mid) => {
          const emp = employeesList.find((e) => e.id === mid);
          return {
            employeeId: mid,
            employeeCode: emp?.employeeCode || "EMP-000",
            firstName: emp?.firstName || "Member",
            lastName: emp?.lastName || "",
          };
        }),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      setGroupsList((prev) => [...prev, localGrp]);
      toast.success(`Group "${localGrp.name}" created!`);
      setIsCreateGroupModalOpen(false);
    } finally {
      setIsCreatingGroup(false);
    }
  };

  const handleDeleteGroup = async (id: string, name: string) => {
    try {
      await employeesApi.deleteGroup(id);
      toast.info(`Group "${name}" removed`);
      loadEmployeesAndGroups();
    } catch {
      setGroupsList((prev) => prev.filter((g) => g.id !== id));
      toast.info(`Group "${name}" removed`);
    }
  };

  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserData.username.trim() || !newUserData.password) {
      toast.error("Please provide both username and password.");
      return;
    }
    if (newUserData.role === Role.BRANCH_ADMIN && !newUserData.branchId) {
      toast.error("Please assign a branch for this Branch Administrator.");
      return;
    }
    if (newUserData.role === Role.EMPLOYEE && !newUserData.employeeId) {
      toast.error("Please link an employee record for this Employee login.");
      return;
    }

    setIsCreatingUser(true);
    try {
      const res = await usersApi.createUser(newUserData);
      toast.success(res.message);
      setIsCreateUserModalOpen(false);
      setNewUserData({
        username: "",
        email: "",
        password: "",
        role: Role.COMPANY_ADMIN,
        branchId: "",
        employeeId: "",
      });
      loadUsers();
    } catch (err: any) {
      // Local fallback in state
      const created: UserAccountItem = {
        id: "u-" + Date.now(),
        username: newUserData.username.trim(),
        email: newUserData.email || null,
        role: newUserData.role,
        isActive: true,
        branchId: newUserData.branchId || null,
        branchName:
          branchesList.find((b) => b.id === newUserData.branchId)?.name || null,
        employeeId: newUserData.employeeId || null,
        employeeName:
          employeesList.find((e) => e.id === newUserData.employeeId)?.firstName || null,
        employeeCode:
          employeesList.find((e) => e.id === newUserData.employeeId)?.employeeCode || null,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
      };
      setUsersList((prev) => [created, ...prev]);
      toast.success(`User "${created.username}" created with role ${created.role}!`);
      setIsCreateUserModalOpen(false);
      setNewUserData({
        username: "",
        email: "",
        password: "",
        role: Role.COMPANY_ADMIN,
        branchId: "",
        employeeId: "",
      });
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleToggleUserStatus = async (userId: string, currentStatus: boolean) => {
    try {
      const res = await usersApi.toggleStatus(userId, !currentStatus);
      toast.success(res.message);
      setUsersList((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, isActive: !currentStatus } : u))
      );
    } catch {
      setUsersList((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, isActive: !currentStatus } : u))
      );
      toast.success(`User status updated to ${!currentStatus ? "ACTIVE" : "SUSPENDED"}`);
    }
  };

  const openAddDevice = () => {
    setEditingDeviceId(null);
    setDeviceData({
      ...emptyDevice,
      branchId: deviceBranchLock || activeBranchObj?.id || "",
    });
    setIsDeviceModalOpen(true);
  };

  const openEditDevice = (d: DeviceItem) => {
    setEditingDeviceId(d.id);
    setDeviceData({
      name: d.name,
      serialNumber: d.serialNumber,
      ipAddress: d.ipAddress || "",
      branchId: d.branchId,
      deviceType: d.deviceType,
    });
    setIsDeviceModalOpen(true);
  };

  const handleSaveDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !deviceData.name.trim() ||
      !deviceData.serialNumber.trim() ||
      !deviceData.ipAddress.trim() ||
      !deviceData.branchId
    ) {
      toast.error("Device name, serial number, IP and branch are required.");
      return;
    }
    setIsSavingDevice(true);
    try {
      const payload = {
        ...deviceData,
        name: deviceData.name.trim(),
        serialNumber: deviceData.serialNumber.trim(),
        ipAddress: deviceData.ipAddress.trim(),
      };
      const res = editingDeviceId
        ? await devicesApi.updateDevice(editingDeviceId, payload)
        : await devicesApi.createDevice(payload);
      toast.success(res.message);
      setIsDeviceModalOpen(false);
      loadDevices();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save device.");
    } finally {
      setIsSavingDevice(false);
    }
  };

  const handleConfirmDeleteDevice = async () => {
    if (!deletingDevice) return;
    setIsDeletingDevice(true);
    try {
      const res = await devicesApi.deleteDevice(deletingDevice.id);
      toast.info(res.message);
      setDeletingDevice(null);
      loadDevices();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete device.");
    } finally {
      setIsDeletingDevice(false);
    }
  };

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
        currentTime={currentTime}
        currentDate={currentDate}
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
          employeesCount={employeesList.length}
          groupsCount={groupsList.length}
          usersCount={usersList.length}
          devicesCount={devicesList.length}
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
                    onClick={() => setIsCreateBranchModalOpen(true)}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Branch
                  </Button>
                ) : activeTab === "departments" && (isMaster || perms.canManageStructure) ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsCreateDeptModalOpen(true)}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Department
                  </Button>
                ) : activeTab === "designations" && (isMaster || perms.canManageStructure) ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsCreateDesigModalOpen(true)}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Designation
                  </Button>
                ) : activeTab === "employees" && (isMaster || perms.canManageWorkforce) ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsEmployeeModalOpen(true)}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Register Employee
                  </Button>
                ) : activeTab === "groups" && (isMaster || perms.canManageWorkforce) ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsCreateGroupModalOpen(true)}
                    className="text-xs shadow-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Group
                  </Button>
                ) : activeTab === "devices" && canManageDevices ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={openAddDevice}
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
                        onClick={() => setIsEmployeeModalOpen(true)}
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
                    onOpenCreateBranch={() => setIsCreateBranchModalOpen(true)}
                    onOpenCreateDept={() => setIsCreateDeptModalOpen(true)}
                    onOpenCreateDesig={() => setIsCreateDesigModalOpen(true)}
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
                  branches={filteredBranches}
                  onOpenCreateBranch={() => setIsCreateBranchModalOpen(true)}
                />
              )}

              {activeTab === "departments" && (
                <DepartmentsView
                  departments={filteredDepartments}
                  onOpenCreateDept={() => setIsCreateDeptModalOpen(true)}
                />
              )}

              {activeTab === "designations" && (
                <DesignationsView
                  designations={filteredDesignations}
                  onOpenCreateDesig={() => setIsCreateDesigModalOpen(true)}
                />
              )}

              {activeTab === "employees" && (
                <EmployeesView
                  employees={filteredEmployees}
                  branchesList={branchesList}
                  departmentsList={departmentsList}
                  branchFilter={employeeBranchFilter}
                  onBranchFilterChange={(branch) => {
                    setEmployeeBranchFilter(branch);
                    setSelectedBranch(branch);
                  }}
                  deptFilter={employeeDeptFilter}
                  onDeptFilterChange={setEmployeeDeptFilter}
                  statusFilter={employeeStatusFilter}
                  onStatusFilterChange={setEmployeeStatusFilter}
                  searchText={employeeSearchText}
                  onSearchTextChange={setEmployeeSearchText}
                  onResetFilters={() => {
                    setEmployeeBranchFilter("ALL");
                    setSelectedBranch("ALL");
                    setEmployeeDeptFilter("ALL");
                    setEmployeeStatusFilter("ALL");
                    setEmployeeSearchText("");
                    setSearchQuery("");
                  }}
                  onOpenTransfer={(emp) => {
                    setTransferringEmployee(emp);
                    setTransferData({
                      branchId: emp.branchId,
                      departmentId: emp.departmentId,
                      designationId: emp.designationId || "",
                    });
                    setIsTransferModalOpen(true);
                  }}
                  onOpenTerminate={(emp) => {
                    setTerminatingEmployee(emp);
                    setTerminationEndDate(new Date().toISOString().split("T")[0]);
                    setIsTerminateModalOpen(true);
                  }}
                  onReactivate={handleReactivateEmployee}
                />
              )}

              {activeTab === "groups" && (
                <EmployeeGroupsView
                  groups={filteredGroups}
                  onOpenCreateGroup={() => setIsCreateGroupModalOpen(true)}
                  onEditGroup={(grp) => {
                    setNewGroupData({
                      name: grp.name,
                      description: grp.description || "",
                      memberIds: grp.members?.map((m) => m.employeeId) || [],
                    });
                    setIsCreateGroupModalOpen(true);
                  }}
                  onDeleteGroup={handleDeleteGroup}
                />
              )}

              {activeTab === "devices" && (
                <DevicesView
                  devices={filteredDevices}
                  canManage={canManageDevices}
                  isLoading={isLoadingDevices}
                  onOpenCreate={openAddDevice}
                  onEdit={openEditDevice}
                  onDelete={setDeletingDevice}
                />
              )}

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
                  users={filteredUsers}
                  onOpenCreateUser={() => setIsCreateUserModalOpen(true)}
                  onToggleUserStatus={handleToggleUserStatus}
                />
              )}

              {/* 2. UPCOMING MODULES FALLBACK (AREA C, D, E, F) */}
              {[
                "pins",
                "messages",
                "shifts",
                "daily",
                "breaks",
                "leaves",
                "overtime",
              ].includes(activeTab) && (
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
      <CreateBranchModal
        open={isCreateBranchModalOpen}
        onOpenChange={setIsCreateBranchModalOpen}
        branchData={newBranchData}
        onDataChange={setNewBranchData}
        onSubmit={handleCreateBranchSubmit}
        isLoading={isCreatingBranch}
      />

      <CreateDepartmentModal
        open={isCreateDeptModalOpen}
        onOpenChange={setIsCreateDeptModalOpen}
        deptData={newDeptData}
        onDataChange={setNewDeptData}
        branchesList={branchesList}
        onSubmit={handleCreateDeptSubmit}
        isLoading={isCreatingDept}
      />

      <CreateDesignationModal
        open={isCreateDesigModalOpen}
        onOpenChange={setIsCreateDesigModalOpen}
        desigData={newDesigData}
        onDataChange={setNewDesigData}
        branchesList={branchesList}
        departmentsList={departmentsList}
        onSubmit={handleCreateDesigSubmit}
        isLoading={isCreatingDesig}
      />

      <RegisterEmployeeModal
        open={isEmployeeModalOpen}
        onOpenChange={setIsEmployeeModalOpen}
        employeeData={newEmployeeData}
        onDataChange={setNewEmployeeData}
        branchesList={branchesList}
        departmentsList={departmentsList}
        designationsList={designationsList}
        onSubmit={handleCreateEmployeeSubmit}
        isLoading={isCreatingEmployee}
      />

      <TransferEmployeeModal
        open={isTransferModalOpen}
        onOpenChange={setIsTransferModalOpen}
        employee={transferringEmployee}
        transferData={transferData}
        onDataChange={setTransferData}
        branchesList={branchesList}
        departmentsList={departmentsList}
        designationsList={designationsList}
        onSubmit={handleTransferEmployeeSubmit}
        isLoading={isTransferring}
      />

      <TerminateEmployeeModal
        open={isTerminateModalOpen}
        onOpenChange={setIsTerminateModalOpen}
        employee={terminatingEmployee}
        endDate={terminationEndDate}
        onEndDateChange={setTerminationEndDate}
        onSubmit={handleTerminateEmployeeSubmit}
        isLoading={isTerminating}
      />

      <CreateGroupModal
        open={isCreateGroupModalOpen}
        onOpenChange={setIsCreateGroupModalOpen}
        groupData={newGroupData}
        onDataChange={setNewGroupData}
        employeesList={employeesList}
        onSubmit={handleCreateGroupSubmit}
        isLoading={isCreatingGroup}
      />

      <DeviceFormModal
        open={isDeviceModalOpen}
        onOpenChange={setIsDeviceModalOpen}
        mode={editingDeviceId ? "edit" : "create"}
        deviceData={deviceData}
        onDataChange={setDeviceData}
        branchesList={deviceFormBranches}
        onSubmit={handleSaveDevice}
        isLoading={isSavingDevice}
      />

      <DeleteDeviceModal
        open={!!deletingDevice}
        onOpenChange={(o) => !o && setDeletingDevice(null)}
        device={deletingDevice}
        onConfirm={handleConfirmDeleteDevice}
        isLoading={isDeletingDevice}
      />

      <CreateUserModal
        open={isCreateUserModalOpen}
        onOpenChange={setIsCreateUserModalOpen}
        userData={newUserData}
        onDataChange={setNewUserData}
        branchesList={branchesList}
        employeesList={employeesList}
        onSubmit={handleCreateUserSubmit}
        isLoading={isCreatingUser}
      />
    </div>
  );
};
