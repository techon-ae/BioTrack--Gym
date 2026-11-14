import { apiClient } from "@/lib/api-client";
import type { EmployeeRecord, EmployeeGroupRecord } from "@biometric/shared";

export interface CreateEmployeePayload {
  employeeCode: string;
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
  devicePrivilege?: string;
  branchId: string;
  departmentId: string;
  designationId?: string;
  joinDate?: string;
  status?: "ACTIVE" | "INACTIVE" | "TERMINATED";
}

export interface UpdateEmployeePayload {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  gender?: string;
  birthDate?: string;
  passportNo?: string;
  cardNo?: string;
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

export const EMPLOYEES_PAGE_SIZE = 25;

/** What an employee works today, by the schedule (assignments, weekends, holidays). */
export interface TodayShift {
  employeeId: string;
  date: string;
  shift: { name: string; startTime: string; endTime: string } | null;
  dayType: "WORKING" | "WEEKEND" | "HOLIDAY";
  holidayName: string | null;
  employed: boolean;
  /** Two shifts claim this person on this day. */
  conflict: boolean;
}

export const employeesApi = {
  getEmployees(params?: {
    branchId?: string;
    departmentId?: string;
    status?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }) {
    const query = new URLSearchParams();
    if (params?.branchId) query.append("branchId", params.branchId);
    if (params?.departmentId) query.append("departmentId", params.departmentId);
    if (params?.status) query.append("status", params.status);
    if (params?.search) query.append("search", params.search);
    if (params?.page) query.append("page", String(params.page));
    if (params?.pageSize) query.append("pageSize", String(params.pageSize));
    const qs = query.toString();
    return apiClient<Page<EmployeeRecord>>(`/employees${qs ? `?${qs}` : ""}`);
  },

  /** Today's shift of up to 100 employees. */
  getTodayShifts(ids: string[]) {
    return apiClient<TodayShift[]>(`/shifts/today?ids=${ids.join(",")}`);
  },

  /** Every employee (capped at 1000) for pickers that cannot work from one page. */
  getEmployeeOptions() {
    return apiClient<EmployeeRecord[]>("/employees/options");
  },

  getEmployeeById(id: string) {
    return apiClient<EmployeeRecord>(`/employees/${id}`);
  },

  createEmployee(payload: CreateEmployeePayload) {
    return apiClient<EmployeeRecord>("/employees", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  /** Sets the employee photo (a small JPEG made in the browser). */
  uploadPhoto(id: string, photo: Blob) {
    const body = new FormData();
    body.append("photo", photo, "photo.jpg");
    return apiClient<{ photoUpdatedAt: string }>(`/employees/${id}/photo`, { method: "POST", body });
  },

  deleteEmployee(id: string) {
    return apiClient<{ message: string }>(`/employees/${id}`, { method: "DELETE" });
  },

  deletePhoto(id: string) {
    return apiClient<{ message: string }>(`/employees/${id}/photo`, { method: "DELETE" });
  },

  updateEmployee(id: string, payload: UpdateEmployeePayload) {
    return apiClient<EmployeeRecord>(`/employees/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  getGroups() {
    return apiClient<EmployeeGroupRecord[]>("/employees/groups");
  },

  createGroup(payload: CreateGroupPayload) {
    return apiClient<EmployeeGroupRecord>("/employees/groups", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateGroup(id: string, payload: UpdateGroupPayload) {
    return apiClient<EmployeeGroupRecord>(`/employees/groups/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  deleteGroup(id: string) {
    return apiClient<{ message: string; id: string }>(`/employees/groups/${id}`, {
      method: "DELETE",
    });
  },
};

