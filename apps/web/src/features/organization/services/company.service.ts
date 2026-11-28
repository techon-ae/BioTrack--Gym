import type { CompanyDetails, CompanyProfile } from "@biometric/shared";
import { apiClient } from "@/lib/api-client";

const BASE = import.meta.env.VITE_API_URL || "/api";

export const companyApi = {
  get() {
    return apiClient<CompanyProfile>("/organization/profile");
  },
  save(details: CompanyDetails) {
    return apiClient<CompanyProfile>("/organization/profile", { method: "PUT", body: JSON.stringify(details) });
  },
  uploadLogo(file: File) {
    const body = new FormData();
    body.append("logo", file);
    return apiClient<CompanyProfile>("/organization/profile/logo", { method: "POST", body });
  },
  removeLogo() {
    return apiClient<CompanyProfile>("/organization/profile/logo", { method: "DELETE" });
  },
  /** The picture's address; the version makes browsers fetch a changed logo. */
  logoUrl(version: string) {
    return `${BASE}/organization/profile/logo?v=${encodeURIComponent(version)}`;
  },
};
