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
  status: "TRIAL" | "ACTIVE" | "SUSPENDED" | "CANCELLED";
  timezone: string;
  planCode: string;
  maxBranches?: number | null;
  maxEmployees?: number | null;
  maxDevices?: number | null;
  usage: CompanyUsage;
  trialEndsAt?: string | null;
  suspendedAt?: string | null;
  createdAt: string;
}

export interface CreateCompanyInput {
  name: string;
  slug: string;
  defaultTimezone?: string;
  planCode?: string;
  maxBranches?: number;
  maxEmployees?: number;
  maxDevices?: number;
  trialEndsAt?: string;
  firstAdminEmail: string;
  firstAdminPassword?: string;
}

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
    return apiClient<{ companies: CompanyItem[] }>("/super-admin/companies");
  },

  async createCompany(data: CreateCompanyInput) {
    return apiClient<{
      company: any;
      initialAdmin: { username: string; email: string; temporaryPassword: string };
    }>("/super-admin/companies", {
      method: "POST",
      body: JSON.stringify(data),
    });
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

