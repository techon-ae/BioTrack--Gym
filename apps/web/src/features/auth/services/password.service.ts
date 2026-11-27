import { useQuery } from "@tanstack/react-query";
import { PASSWORD_RULES, type PasswordLevel } from "@biometric/shared";
import { apiClient } from "@/lib/api-client";

interface Message {
  message: string;
}
export interface PasswordPolicy {
  level: PasswordLevel;
  text: string;
}

const json = JSON.stringify;

export const passwordApi = {
  policy: () => apiClient<PasswordPolicy>("/auth/password-policy"),
  setPolicy: (level: PasswordLevel) => apiClient<PasswordPolicy>("/auth/password-policy", { method: "PUT", body: json({ level }) }),
  changeOwn: (currentPassword: string, newPassword: string) =>
    apiClient<Message>("/auth/me/password", { method: "PATCH", body: json({ currentPassword, newPassword }) }),
  setForUser: (userId: string, newPassword: string) =>
    apiClient<Message>(`/users/${userId}/password`, { method: "POST", body: json({ newPassword }) }),
  availability: () => apiClient<{ emailAvailable: boolean }>("/auth/password-reset"),
  requestLink: (corporateId: string, identifier: string) =>
    apiClient<Message>("/auth/password-reset/request", { method: "POST", body: json({ corporateId, identifier }) }),
  checkLink: (token: string) =>
    apiClient<PasswordPolicy & { username: string }>("/auth/password-reset/check", { method: "POST", body: json({ token }) }),
  resetWithLink: (token: string, newPassword: string) =>
    apiClient<Message>("/auth/password-reset/confirm", { method: "POST", body: json({ token, newPassword }) }),
};

export const passwordPolicyKey = ["password-policy"] as const;

/** The company's password rule, for the hint under a new-password box. */
export function usePasswordPolicy(enabled = true) {
  const query = useQuery({ queryKey: passwordPolicyKey, queryFn: passwordApi.policy, enabled });
  const level: PasswordLevel = query.data?.level ?? "MEDIUM";
  return { ...query, level, text: PASSWORD_RULES[level].text };
}
