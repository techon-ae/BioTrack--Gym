import { apiClient } from "@/lib/api-client";
import type {
  AuthUser,
  CompanyChoice,
  LoginInput,
  HealthResponse,
} from "@biometric/shared";

export interface AuthApiResponse {
  message: string;
  /** Missing when a company has to be picked first. */
  user?: AuthUser;
  companies?: CompanyChoice[];
}

export const authApi = {
  async login(credentials: LoginInput): Promise<AuthApiResponse> {
    return apiClient<AuthApiResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
  },

  async logout(): Promise<{ message: string }> {
    return apiClient<{ message: string }>("/auth/logout", {
      method: "POST",
    });
  },

  async getProfile(): Promise<{ user: AuthUser }> {
    return apiClient<{ user: AuthUser }>("/auth/me");
  },

  /** Saves how this person wants times shown (12h or 24h) on their account. */
  async setTimeFormat(timeFormat: "12h" | "24h"): Promise<{ timeFormat: "12h" | "24h" }> {
    return apiClient<{ timeFormat: "12h" | "24h" }>("/auth/me/preferences", {
      method: "PATCH",
      body: JSON.stringify({ timeFormat }),
    });
  },

  async checkHealth(): Promise<HealthResponse> {
    return apiClient<HealthResponse>("/health");
  },
};
