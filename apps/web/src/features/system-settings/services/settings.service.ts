import { apiClient } from "@/lib/api-client";
import { localSettings } from "./settings.local";
import type { GymRules, SystemSettings, SystemSettingsInput, WhatsAppLogPage, WhatsAppSettings, WhatsAppSettingsInput } from "./settings.types";

const put = (body: unknown) => ({ method: "PUT", body: JSON.stringify(body) });

export const settingsApi = {
  /** Member rules come from the server; company, tax, email and device options are browser-only. */
  async getSystem(): Promise<SystemSettings> {
    const [members, local] = await Promise.all([apiClient<GymRules>("/gym-settings"), localSettings.load()]);
    return { ...local, members };
  },

  async saveSystem(input: SystemSettingsInput): Promise<SystemSettings> {
    const members = await apiClient<GymRules>("/gym-settings", put(input.members));
    return { ...localSettings.save(input), members };
  },

  getWhatsApp: () => apiClient<WhatsAppSettings>("/whatsapp-settings"),
  getWhatsAppLog: (params: { status?: string; kind?: string; page: number; pageSize: number }) => {
    const q = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize) });
    if (params.status) q.set("status", params.status);
    if (params.kind) q.set("kind", params.kind);
    return apiClient<WhatsAppLogPage>(`/whatsapp-settings/messages?${q}`);
  },
  saveWhatsApp: (input: WhatsAppSettingsInput) => apiClient<WhatsAppSettings>("/whatsapp-settings", put(input)),
};
