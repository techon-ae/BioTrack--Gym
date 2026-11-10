import { apiClient } from "@/lib/api-client";
import {
  Role,
  RolePermissionsConfig,
  AuditLogItem,
  type CustomRoleBase,
  type CustomRoleItem,
  type ModulePermissions,
} from "@biometric/shared";

export interface UserAccountItem {
  id: string;
  username: string;
  email: string | null;
  role: Role;
  /** Company-made role, when set; `role` is then its base (reach). */
  customRoleId: string | null;
  customRoleName: string | null;
  isActive: boolean;
  branchId: string | null;
  branchName: string | null;
  employeeId: string | null;
  employeeName: string | null;
  employeeCode: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface CreateUserInput {
  username: string;
  email?: string;
  password: string;
  role: Role;
  branchId?: string;
  employeeId?: string;
  customRoleId?: string;
}

export interface CustomRoleInput {
  name: string;
  baseRole: CustomRoleBase;
  description?: string;
}

export interface ChangeRoleInput {
  role: Role;
  customRoleId?: string;
  branchId?: string;
  employeeId?: string;
}

/** Drops empty optional fields so the API's strict validation only sees real values. */
const compact = <T extends object>(data: T) =>
  Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== "" && v !== null));

export const usersApi = {
  async getUsers(): Promise<UserAccountItem[]> {
    return apiClient<UserAccountItem[]>("/users");
  },

  async createUser(data: CreateUserInput): Promise<{ message: string; user: any }> {
    return apiClient<{ message: string; user: any }>("/users", {
      method: "POST",
      body: JSON.stringify(compact(data)),
    });
  },

  getCustomRoles: () => apiClient<CustomRoleItem[]>("/users/custom-roles"),

  createCustomRole: (data: CustomRoleInput) =>
    apiClient<CustomRoleItem>("/users/custom-roles", { method: "POST", body: JSON.stringify(compact(data)) }),

  updateCustomRole: (id: string, data: { name?: string; description?: string }) =>
    apiClient<CustomRoleItem>(`/users/custom-roles/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  updateCustomRolePermissions: (id: string, modules: ModulePermissions) =>
    apiClient<CustomRoleItem>(`/users/custom-roles/${id}/permissions`, {
      method: "PATCH",
      body: JSON.stringify({ modules }),
    }),

  deleteCustomRole: (id: string) =>
    apiClient<{ message: string }>(`/users/custom-roles/${id}`, { method: "DELETE" }),

  changeUserRole: (userId: string, data: ChangeRoleInput) =>
    apiClient<{ message: string }>(`/users/${userId}/role`, { method: "PATCH", body: JSON.stringify(compact(data)) }),

  async toggleStatus(id: string, isActive: boolean): Promise<{ message: string }> {
    return apiClient<{ message: string }>(`/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    });
  },

  async getRolePermissions(): Promise<RolePermissionsConfig[]> {
    return apiClient<RolePermissionsConfig[]>("/users/roles/permissions");
  },

  async updateRolePermissions(
    role: Role,
    modules: ModulePermissions
  ): Promise<RolePermissionsConfig> {
    return apiClient<RolePermissionsConfig>(`/users/roles/${role}/permissions`, {
      method: "PATCH",
      body: JSON.stringify({ modules }),
    });
  },

  async resetRolePermissions(role: Role): Promise<RolePermissionsConfig> {
    return apiClient<RolePermissionsConfig>(`/users/roles/${role}/permissions/reset`, {
      method: "POST",
    });
  },

  async getAuditLogs(): Promise<AuditLogItem[]> {
    return apiClient<AuditLogItem[]>("/users/audit-logs");
  },
};
