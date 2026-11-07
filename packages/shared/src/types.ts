import type { Role } from "./enums.js";

/**
 * User entity representation (all fields from the database row, minus password).
 */
export interface User {
  id: string;
  organizationId?: string;
  username: string;
  email?: string | null;
  name?: string | null;
  role: Role;
  employeeId?: string | null;
  employeeCode?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  isActive?: boolean;
  permissions?: RolePermissionsConfig;
  createdAt: string | Date;
  updatedAt: string | Date;
}

/**
 * Public user profile without sensitive fields.
 */
export type AuthUser = Omit<User, "password">;

/**
 * Standard Auth response from login/register (cookie-based, no token in body).
 */
export interface AuthResponse {
  message: string;
  user: AuthUser;
}

/**
 * Standard API health response.
 */
export interface HealthResponse {
  status: "ok" | "error";
  service?: string;
  timestamp?: string;
  database?: {
    status: "connected" | "disconnected";
    latencyMs?: number;
  };
}

export interface EmployeeRecord {
  id: string;
  organizationId: string;
  employeeCode: string;
  devicePin: string;
  firstName: string;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  branchId: string;
  branchName?: string;
  departmentId: string;
  departmentName?: string;
  designationId?: string | null;
  designationName?: string | null;
  joinDate?: string | null;
  endDate?: string | null;
  status: "ACTIVE" | "INACTIVE" | "TERMINATED";
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface EmployeeGroupRecord {
  id: string;
  organizationId: string;
  name: string;
  description?: string | null;
  memberCount?: number;
  members?: {
    groupId?: string;
    employeeId: string;
    employeeCode: string;
    firstName: string;
    lastName?: string | null;
  }[];
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface RolePermissionsConfig {
  role: Role;
  canManageStructure: boolean; // Branches & Departments (Area A)
  canManageWorkforce: boolean; // Employees, Transfers & Terminations (Area A/C)
  canManageDevices: boolean;   // Biometric Terminals Port 4370 (Area C)
  canManageShifts: boolean;    // Shifts, Rosters & Timetables (Area D)
  canApproveRequests: boolean; // Leaves, Overtime & Missing Punches (Area G)
  canExportReports: boolean;   // Export attendance logs to CSV/Excel (Area F)
  canViewPunches: boolean;     // Read raw punches collected from devices (Punch Collection)
}

export const DEFAULT_ROLE_PERMISSIONS: Record<Role, Omit<RolePermissionsConfig, "role">> = {
  COMPANY_ADMIN: {
    canManageStructure: true,
    canManageWorkforce: true,
    canManageDevices: true,
    canManageShifts: true,
    canApproveRequests: true,
    canExportReports: true,
    canViewPunches: true,
  },
  HR_ADMIN: {
    canManageStructure: false,
    canManageWorkforce: true,
    canManageDevices: false,
    canManageShifts: true,
    canApproveRequests: true,
    canExportReports: true,
    canViewPunches: true,
  },
  BRANCH_ADMIN: {
    canManageStructure: false,
    canManageWorkforce: true,
    canManageDevices: true,
    canManageShifts: false,
    canApproveRequests: true,
    canExportReports: true,
    canViewPunches: true,
  },
  MANAGER: {
    canManageStructure: false,
    canManageWorkforce: false,
    canManageDevices: false,
    canManageShifts: false,
    canApproveRequests: true,
    canExportReports: false,
    canViewPunches: false,
  },
  EMPLOYEE: {
    canManageStructure: false,
    canManageWorkforce: false,
    canManageDevices: false,
    canManageShifts: false,
    canApproveRequests: false,
    canExportReports: false,
    canViewPunches: false,
  },
};

export interface AuditLogItem {
  id: number;
  action: string;
  entity: string;
  entityId?: string | null;
  details?: Record<string, any> | null;
  ipAddress?: string | null;
  createdAt: string | Date;
  userId?: string | null;
  username?: string | null;
  userRole?: Role | string | null;
}

export interface PolicyRuleSetConfig {
  id?: string;
  name: string;
  scope: string;
  gracePeriodMinutes: number;
  halfDayLateMinutes: number;
  fullDayLateMinutes: number;
  earlyLeaveMinutes: number;
  missingCheckoutResult: "INCOMPLETE" | "ABSENT";
  overtimeMode: "DISABLED" | "APPROVAL" | "AUTO";
  weekendOtEnabled: boolean;
  holidayOtEnabled: boolean;
  isActive: boolean;
}



