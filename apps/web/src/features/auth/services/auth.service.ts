import { apiClient } from "@/lib/api-client";
import type {
  AuthUser,
  LoginInput,
  RegisterInput,
  HealthResponse,
} from "@biometric/shared";

export interface AuthApiResponse {
  message: string;
  user: AuthUser;
}

export const authApi = {
  async login(credentials: LoginInput): Promise<AuthApiResponse> {
    return apiClient<AuthApiResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
  },

  async register(data: RegisterInput): Promise<AuthApiResponse> {
    return apiClient<AuthApiResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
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

  async checkHealth(): Promise<HealthResponse> {
    return apiClient<HealthResponse>("/health");
  },
};
