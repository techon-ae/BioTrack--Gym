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
  branchId?: string | null;
  isActive?: boolean;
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

