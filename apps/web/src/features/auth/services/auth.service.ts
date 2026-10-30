import { apiClient } from "@/lib/api-client";
import type {
  AuthResponse,
  AuthUser,
  LoginInput,
  RegisterInput,
  HealthResponse,
} from "@biometric/shared";

export const authApi = {
  async login(credentials: LoginInput): Promise<AuthResponse> {
    return apiClient<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
  },

  async register(data: RegisterInput): Promise<AuthResponse> {
    return apiClient<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  async getProfile(): Promise<{ user: AuthUser }> {
    return apiClient<{ user: AuthUser }>("/auth/me");
  },

  async checkHealth(): Promise<HealthResponse> {
    return apiClient<HealthResponse>("/health");
  },
};
