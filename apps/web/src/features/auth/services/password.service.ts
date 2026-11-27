import { apiClient } from "@/lib/api-client";

interface Message {
  message: string;
}

const json = JSON.stringify;

export const passwordApi = {
  changeOwn: (currentPassword: string, newPassword: string) =>
    apiClient<Message>("/auth/me/password", { method: "PATCH", body: json({ currentPassword, newPassword }) }),
  setForUser: (userId: string, newPassword: string) =>
    apiClient<Message>(`/users/${userId}/password`, { method: "POST", body: json({ newPassword }) }),
  availability: () => apiClient<{ emailAvailable: boolean }>("/auth/password-reset"),
  requestLink: (identifier: string) =>
    apiClient<Message>("/auth/password-reset/request", { method: "POST", body: json({ identifier }) }),
  checkLink: (token: string) =>
    apiClient<{ username: string }>("/auth/password-reset/check", { method: "POST", body: json({ token }) }),
  resetWithLink: (token: string, newPassword: string) =>
    apiClient<Message>("/auth/password-reset/confirm", { method: "POST", body: json({ token, newPassword }) }),
};
