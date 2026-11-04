import { apiClient } from "@/lib/api-client";

export interface BranchItem {
  id: string;
  name: string;
  timezone: string;
  isActive: boolean;
  employeeCount?: number;
}

export interface DepartmentItem {
  id: string;
  name: string;
  branchId: string;
  branchName: string;
  hodEmployeeId?: string | null;
  isActive: boolean;
}

export interface DesignationItem {
  id: string;
  name: string;
  isActive: boolean;
  departmentsCount: number;
  branchesCount: number;
}

export const organizationApi = {
  getBranches() {
    return apiClient<BranchItem[]>("/organization/branches");
  },
  createBranch(data: { name: string; username: string; password: string }) {
    return apiClient<{ message: string; branch: BranchItem }>("/organization/branches", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  deactivateBranch(id: string) {
    return apiClient<{ message: string }>(`/organization/branches/${id}/deactivate`, {
      method: "PATCH",
    });
  },
  getDepartments() {
    return apiClient<DepartmentItem[]>("/organization/departments");
  },
  createDepartment(data: { name: string; branchId: string; hodEmployeeId?: string | null }) {
    return apiClient<{ message: string; department: DepartmentItem }>("/organization/departments", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  deactivateDepartment(id: string) {
    return apiClient<{ message: string }>(`/organization/departments/${id}/deactivate`, {
      method: "PATCH",
    });
  },
  getDesignations() {
    return apiClient<DesignationItem[]>("/organization/designations");
  },
  createDesignation(data: { name: string; departmentIds: string[]; branchIds: string[] }) {
    return apiClient<{ message: string; designation: DesignationItem }>("/organization/designations", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  deactivateDesignation(id: string) {
    return apiClient<{ message: string }>(`/organization/designations/${id}/deactivate`, {
      method: "PATCH",
    });
  },
};

