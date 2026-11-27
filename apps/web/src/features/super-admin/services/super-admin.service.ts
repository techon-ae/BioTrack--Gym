import type { BillingPeriod } from "@biometric/shared";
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
  /** Suspended automatically because the subscription ended. */
  suspendedForSubscription?: boolean;
  createdAt: string;
}

export interface CreateCompanyInput {
  name: string;
  defaultTimezone?: string;
  planCode?: string;
  maxBranches?: number;
  maxEmployees?: number;
  maxDevices?: number;
  trialEndsAt?: string;
  firstAdminEmail: string;
  firstAdminPassword?: string;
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

export interface PlanInput {
  name: string;
  price: number;
  currency: string;
  billingPeriod: BillingPeriod;
  maxBranches: number | null;
  maxEmployees: number | null;
  maxDevices: number | null;
}

export interface Plan extends PlanInput {
  id: string;
  isActive: boolean;
}

export interface SubscriptionInput {
  companyId: string;
  planId: string;
  startsOn: string;
  endsOn: string;
  price?: number;
  note?: string;
}

export interface Subscription extends Omit<PlanInput, "name"> {
  id: string;
  companyId: string;
  companyName: string;
  planId: string;
  planName: string;
  startsOn: string;
  endsOn: string;
  note: string | null;
  cancelledAt: string | null;
  createdAt: string;
}

export const superAdminKeys = {
  all: ["super-admin"] as const,
  companies: ["super-admin", "companies"] as const,
  devices: ["super-admin", "devices"] as const,
  audit: ["super-admin", "audit"] as const,
  plans: ["super-admin", "plans"] as const,
  subscriptions: ["super-admin", "subscriptions"] as const,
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

  async getPlans() {
    return (await apiClient<{ plans: Plan[] }>("/super-admin/plans")).plans;
  },

  createPlan(data: PlanInput) {
    return apiClient<Plan>("/super-admin/plans", { method: "POST", body: JSON.stringify(data) });
  },

  updatePlan(id: string, data: PlanInput) {
    return apiClient<Plan>(`/super-admin/plans/${id}`, { method: "PUT", body: JSON.stringify(data) });
  },

  setPlanActive(id: string, isActive: boolean) {
    return apiClient<Plan>(`/super-admin/plans/${id}/active`, { method: "PATCH", body: JSON.stringify({ isActive }) });
  },

  async getSubscriptions() {
    return (await apiClient<{ subscriptions: Subscription[] }>("/super-admin/subscriptions")).subscriptions;
  },

  createSubscription(data: SubscriptionInput) {
    return apiClient<Subscription>("/super-admin/subscriptions", { method: "POST", body: JSON.stringify(data) });
  },

  cancelSubscription(id: string) {
    return apiClient<{ message: string }>(`/super-admin/subscriptions/${id}/cancel`, { method: "POST" });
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

