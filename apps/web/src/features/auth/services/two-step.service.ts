import type { TwoStepSetup, TwoStepStatus } from "@biometric/shared";
import { apiClient } from "@/lib/api-client";

const post = <T>(path: string, body: unknown) => apiClient<T>(path, { method: "POST", body: JSON.stringify(body) });

export const twoStepApi = {
  status: () => apiClient<TwoStepStatus>("/auth/me/two-step"),
  setup: (password: string) => post<TwoStepSetup>("/auth/me/two-step/setup", { password }),
  confirm: (code: string) => post<{ recoveryCodes: string[] }>("/auth/me/two-step/confirm", { code }),
  disable: (password: string) => post<{ message: string }>("/auth/me/two-step/disable", { password }),
};
