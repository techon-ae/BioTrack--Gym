import { apiClient } from "@/lib/api-client";
import { downloadFile } from "@/lib/download-file";
import type { MemberRecord, MemberGroupRecord } from "@biometric/shared";

/** What the member form must follow: set in Settings > System settings, enforced by the API. */
export interface MemberFormRules {
  autoMemberCode: boolean;
  memberCodePrefix: string;
  autoCardNo: boolean;
  requireMobile: boolean;
  requireReferenceNo: boolean;
}

export interface CreateMemberPayload {
  /** Left out when the gym numbers members automatically. */
  memberCode?: string;
  devicePin: string;
  firstName: string;
  lastName?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  gender?: string;
  birthDate?: string;
  passportNo?: string;
  cardNo?: string;
  referenceNo?: string;
  nationality?: string;
  nationalId?: string;
  idExpiryDate?: string;
  address?: string;
  city?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bloodGroup?: string;
  heightCm?: string;
  weightKg?: string;
  medicalNotes?: string;
  fitnessGoal?: string;
  source?: string;
  notes?: string;
  devicePrivilege?: string;
  branchId: string;
  departmentId?: string;
  designationId?: string;
  joinDate?: string;
  status?: "ACTIVE" | "INACTIVE" | "TERMINATED";
}

export interface UpdateMemberPayload {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  gender?: string;
  birthDate?: string;
  passportNo?: string;
  cardNo?: string;
  referenceNo?: string;
  nationality?: string;
  nationalId?: string;
  idExpiryDate?: string;
  address?: string;
  city?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bloodGroup?: string;
  heightCm?: string;
  weightKg?: string;
  medicalNotes?: string;
  fitnessGoal?: string;
  source?: string;
  notes?: string;
  devicePrivilege?: string;
  branchId?: string;
  departmentId?: string;
  designationId?: string | null;
  joinDate?: string;
  endDate?: string | null;
  status?: "ACTIVE" | "INACTIVE" | "TERMINATED";
}

export interface CreateGroupPayload {
  name: string;
  description?: string;
  memberIds?: string[];
}

export interface UpdateGroupPayload {
  name?: string;
  description?: string;
  memberIds?: string[];
}

/** One page of results from a paged list endpoint. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const MEMBERS_PAGE_SIZE = 25;
/** Rows-per-page choices on the members list. */
export const MEMBERS_PAGE_SIZES = [20, 25, 40, 60, 80, 100] as const;

/** What a member works today, by the schedule (assignments, weekends, holidays). */
export const membersApi = {
  formRules: () => apiClient<MemberFormRules>("/members/rules"),
  /** Downloads the filtered list as an Excel file (the server keeps to the first 10,000 rows). */
  exportExcel(params: { branchId?: string; departmentId?: string; status?: string; search?: string; identity?: string }) {
    const query = new URLSearchParams();
    if (params.branchId) query.append("branchId", params.branchId);
    if (params.departmentId) query.append("departmentId", params.departmentId);
    if (params.status) query.append("status", params.status);
    if (params.search) query.append("search", params.search);
    if (params.identity) query.append("identity", params.identity);
    const text = query.toString();
    return downloadFile(`/members/export${text ? `?${text}` : ""}`, "members.xlsx");
  },

  getMembers(params?: {
    branchId?: string;
    departmentId?: string;
    status?: string;
    search?: string;
    identity?: string;
    page?: number;
    pageSize?: number;
  }) {
    const query = new URLSearchParams();
    if (params?.branchId) query.append("branchId", params.branchId);
    if (params?.departmentId) query.append("departmentId", params.departmentId);
    if (params?.status) query.append("status", params.status);
    if (params?.search) query.append("search", params.search);
    if (params?.identity) query.append("identity", params.identity);
    if (params?.page) query.append("page", String(params.page));
    if (params?.pageSize) query.append("pageSize", String(params.pageSize));
    const qs = query.toString();
    return apiClient<Page<MemberRecord>>(`/members${qs ? `?${qs}` : ""}`);
  },

  /** Every member (capped at 1000) for pickers that cannot work from one page. */
  getMemberOptions() {
    return apiClient<MemberRecord[]>("/members/options");
  },

  getMemberById(id: string) {
    return apiClient<MemberRecord>(`/members/${id}`);
  },

  /** The create route answers with the saved row as the database names it (snake_case). */
  createMember(payload: CreateMemberPayload) {
    return apiClient<{ id: string; member_code: string; first_name: string }>("/members", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  /** Sets the member photo (a small JPEG made in the browser). */
  uploadPhoto(id: string, photo: Blob) {
    const body = new FormData();
    body.append("photo", photo, "photo.jpg");
    return apiClient<{ photoUpdatedAt: string }>(`/members/${id}/photo`, { method: "POST", body });
  },

  setWhatsapp(id: string, optIn: boolean) {
    return apiClient<{ id: string; whatsappOptIn: boolean; message: string }>(`/members/${id}/whatsapp`, {
      method: "PATCH",
      body: JSON.stringify({ optIn }),
    });
  },

  deleteMember(id: string) {
    return apiClient<{ message: string }>(`/members/${id}`, { method: "DELETE" });
  },

  deletePhoto(id: string) {
    return apiClient<{ message: string }>(`/members/${id}/photo`, { method: "DELETE" });
  },

  updateMember(id: string, payload: UpdateMemberPayload) {
    return apiClient<MemberRecord>(`/members/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  getGroups() {
    return apiClient<MemberGroupRecord[]>("/members/groups");
  },

  createGroup(payload: CreateGroupPayload) {
    return apiClient<MemberGroupRecord>("/members/groups", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateGroup(id: string, payload: UpdateGroupPayload) {
    return apiClient<MemberGroupRecord>(`/members/groups/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  deleteGroup(id: string) {
    return apiClient<{ message: string; id: string }>(`/members/groups/${id}`, {
      method: "DELETE",
    });
  },
};

