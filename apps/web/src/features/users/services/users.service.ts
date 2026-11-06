import { apiClient } from "@/lib/api-client";
import { Role, RolePermissionsConfig, AuditLogItem, PolicyRuleSetConfig } from "@biometric/shared";

export interface UserAccountItem {
  id: string;
  username: string;
  email: string | null;
  role: Role;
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
}

export const usersApi = {
  async getUsers(): Promise<UserAccountItem[]> {
    return apiClient<UserAccountItem[]>("/users");
  },

  async createUser(data: CreateUserInput): Promise<{ message: string; user: any }> {
    return apiClient<{ message: string; user: any }>("/users", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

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
    permissions: Partial<RolePermissionsConfig>
  ): Promise<RolePermissionsConfig> {
    const cleanBody = {
      canManageStructure: permissions.canManageStructure,
      canManageWorkforce: permissions.canManageWorkforce,
      canManageDevices: permissions.canManageDevices,
      canManageShifts: permissions.canManageShifts,
      canApproveRequests: permissions.canApproveRequests,
      canExportReports: permissions.canExportReports,
      canViewPunches: permissions.canViewPunches,
    };
    return apiClient<RolePermissionsConfig>(`/users/roles/${role}/permissions`, {
      method: "PATCH",
      body: JSON.stringify(cleanBody),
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

  async getPolicyRules(): Promise<PolicyRuleSetConfig> {
    return apiClient<PolicyRuleSetConfig>("/users/policy-rules");
  },

  async updatePolicyRules(rules: Partial<PolicyRuleSetConfig>): Promise<PolicyRuleSetConfig> {
    return apiClient<PolicyRuleSetConfig>("/users/policy-rules", {
      method: "PATCH",
      body: JSON.stringify(rules),
    });
  },
};
