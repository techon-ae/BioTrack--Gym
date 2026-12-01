import type { Role } from "./enums.js";
import type { ModulePermissions } from "./permissions.js";
import type { ResolvedScope } from "./access.js";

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
  /** How this person wants times shown: 12-hour or 24-hour. */
  timeFormat?: "12h" | "24h";
  permissions?: RolePermissionsConfig;
  /** The company has the phone app (switched on by the Super Admin): app features are shown only then. */
  mobileApp?: boolean;
  /** Set when the user has a company-made role. */
  customRoleId?: string | null;
  customRoleName?: string | null;
  /** Whose data this person sees, worked out by the server for this session. */
  scope?: ResolvedScope;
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
  mobile?: string | null;
  gender?: "MALE" | "FEMALE" | "OTHER" | null;
  birthDate?: string | null;
  passportNo?: string | null;
  /** Card number the terminal reads (digits). */
  cardNo?: string | null;
  devicePrivilege?: "USER" | "ADMIN";
  /** When the photo was last changed (null = no photo); use it to refresh a cached image. */
  photoUpdatedAt?: string | Date | null;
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

/** A role a company created itself, on top of the five built-in roles. It says WHAT, not whose data. */
export interface CustomRoleItem {
  id: string;
  name: string;
  description: string | null;
  modules: ModulePermissions;
  /** User accounts that have this role (a role in use cannot be deleted). */
  userCount: number;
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

/** The account's two-step sign-in. */
export interface TwoStepStatus {
  enabled: boolean;
  recoveryCodesLeft: number;
}

/** What an authenticator app needs: the key itself, and the same as a QR code address. */
export interface TwoStepSetup {
  secret: string;
  otpauthUrl: string;
}
