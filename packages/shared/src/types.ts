import type { Role } from "./enums.js";
import type { ModulePermissions } from "./permissions.js";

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

/** Effective or saved permissions of one role: Create / Read / Update / Delete per module. */
export interface RolePermissionsConfig {
  role: Role;
  modules: ModulePermissions;
}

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




/** When and how loudly the company alerts about late, early-leave and absence counts. */
export interface AlertSettings {
  lateLimit: number | null;
  earlyLeaveLimit: number | null;
  absenceLimit: number | null;
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "NONE";
  /** 0 = Sunday to 6 = Saturday; used when weekly. */
  weekday: number | null;
  /** 1 to 31; used when monthly (31 in a short month sends on the last day). */
  monthDay: number | null;
}

export interface AlertLogItem {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  alertType: "LATE" | "EARLY_LEAVE" | "ABSENCE";
  periodStart: string;
  periodEnd: string;
  countFound: number;
  limitValue: number;
  recipientEmails: string[];
  status: "PENDING" | "SENT" | "FAILED";
  sentAt: string | null;
  error: string | null;
  createdAt: string;
}

export interface AlertLogPage {
  items: AlertLogItem[];
  total: number;
  page: number;
  pageSize: number;
}
