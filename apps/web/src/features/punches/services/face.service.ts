import { apiClient } from "@/lib/api-client";
import type { FaceSettings } from "@biometric/shared";

export const faceApi = {
  settings: () => apiClient<FaceSettings>("/face/settings"),
  saveSettings: (enabled: boolean) => apiClient<FaceSettings>("/face/settings", { method: "PUT", body: JSON.stringify({ enabled }) }),
};
