import { apiClient } from "@/lib/api-client";

export interface SuperAdminUser {
  id: string;
  name: string;
  email: string;
}

export interface CompanyUsage {
  branches: number;
  employees: number;
  devices: number;
}

export interface CompanyItem {
  id: string;
  name: string;
  slug: string;
  /** Active company administrators, the first one added first. */
  adminEmails: string[];
  /** The same accounts with their ids, for resetting a password. */
  admins: { id: string; email: string }[];
  status: "TRIAL" | "ACTIVE" | "SUSPENDED" | "CANCELLED";
  timezone: string;
  maxBranches: number | null;
  maxEmployees: number | null;
  maxDevices: number | null;
  price: number | null;
  currency: string;
  /** The last day the company may use the app; null: no end. */
  validUntil: string | null;
  /** Whether the company has the AI assistant. */
  assistantEnabled: boolean;
  /** The company has the phone app. */
  mobileAppEnabled: boolean;
  usage: CompanyUsage;
  suspendedAt?: string | null;
  /** Suspended automatically because the end date passed. */
  suspendedForExpiry: boolean;
  createdAt: string;
}

/** What can be set for a company. Null: no limit, no price, no end date. */
export interface CompanySettings {
  name: string;
  defaultTimezone: string;
  maxBranches: number | null;
  maxEmployees: number | null;
  maxDevices: number | null;
  price: number | null;
  currency: string;
  validUntil: string | null;
  assistantEnabled: boolean;
  /** The company has the phone app. */
  mobileAppEnabled: boolean;
}

export interface CreateCompanyInput extends CompanySettings {
  firstAdminEmail: string;
  firstAdminPassword: string;
}

/** A registered terminal, of any company. */
export interface PlatformDevice {
  id: string;
  name: string;
  serialNumber: string;
  companyName: string;
  companySlug: string;
  branchName: string;
  protocol: string;
  ipAddress: string | null;
  isActive: boolean;
  lastSeenAt: string | null;
  lastSyncError: string | null;
  /** What the server's live link says; null when it cannot tell. */
  liveOnline: boolean | null;
}

export interface PlatformAuditLog {
  id: number;
  action: string;
  entity: string;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  companyName: string | null;
  username: string | null;
  superAdminName: string | null;
}

export const superAdminKeys = {
  all: ["super-admin"] as const,
  companies: ["super-admin", "companies"] as const,
  devices: ["super-admin", "devices"] as const,
  audit: ["super-admin", "audit"] as const,
};

export const superAdminApi = {
  async login(credentials: { email: string; password: string }) {
    return apiClient<{ message: string; admin: SuperAdminUser; token: string }>(
      "/super-admin/login",
      {
        method: "POST",
        body: JSON.stringify(credentials),
      },
    );
  },

  async logout() {
    return apiClient<{ message: string }>("/super-admin/logout", {
      method: "POST",
    });
  },

  async getProfile() {
    return apiClient<{ admin: SuperAdminUser }>("/super-admin/me");
  },

  async getCompanies() {
    return (await apiClient<{ companies: CompanyItem[] }>("/super-admin/companies")).companies;
  },

  async getDevices() {
    return (await apiClient<{ devices: PlatformDevice[] }>("/super-admin/devices")).devices;
  },

  async getAuditLogs() {
    return (await apiClient<{ logs: PlatformAuditLog[] }>("/super-admin/audit-logs")).logs;
  },

  async createCompany(data: CreateCompanyInput) {
    return apiClient<{
      company: any;
      initialAdmin: { email: string; temporaryPassword: string };
    }>("/super-admin/companies", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  changePassword(currentPassword: string, newPassword: string) {
    return apiClient<{ message: string }>("/super-admin/me/password", { method: "PATCH", body: JSON.stringify({ currentPassword, newPassword }) });
  },

  resetAdminPassword(companyId: string, userId: string, newPassword: string, turnOffTwoStep: boolean) {
    return apiClient<{ message: string }>(`/super-admin/companies/${companyId}/admins/${userId}/password`, {
      method: "POST",
      body: JSON.stringify({ newPassword, turnOffTwoStep }),
    });
  },

  updateCompany(id: string, data: CompanySettings) {
    return apiClient<{ message: string }>(`/super-admin/companies/${id}`, { method: "PUT", body: JSON.stringify(data) });
  },

  async suspendCompany(id: string) {
    return apiClient<{ message: string }>(`/super-admin/companies/${id}/suspend`, {
      method: "POST",
    });
  },

  async reactivateCompany(id: string) {
    return apiClient<{ message: string }>(`/super-admin/companies/${id}/reactivate`, {
      method: "POST",
    });
  },

  async releaseDeviceSerial(serialNumber: string) {
    return apiClient<{ message: string }>("/super-admin/devices/release-serial", {
      method: "POST",
      body: JSON.stringify({ serialNumber }),
    });
  },
};

