import { Role } from "@biometric/shared";

export interface UserAccountItem {
  id: string;
  username: string;
  email: string | null;
  role: Role;
  isActive: boolean;
  branchId: string | null;
  branchName: string | null;
  employeeId: string | null;
  employeeName: string | null;
  employeeCode: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface CreateUserInput {
  username: string;
  email?: string;
  password: string;
  role: Role;
  branchId?: string;
  employeeId?: string;
}

export const usersApi = {
  async getUsers(): Promise<UserAccountItem[]> {
    const res = await fetch("/api/users", {
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Failed to load portal users");
    }
    return res.json();
  },

  async createUser(data: CreateUserInput): Promise<{ message: string; user: any }> {
    const res = await fetch("/api/users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Failed to create user account");
    }
    return res.json();
  },

  async toggleStatus(id: string, isActive: boolean): Promise<{ message: string }> {
    const res = await fetch(`/api/users/${id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({ isActive }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Failed to update user status");
    }
    return res.json();
  },
};

