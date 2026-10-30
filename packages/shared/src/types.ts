import type { UserRole } from "./enums.js";

/**
 * User entity representation.
 */
export interface User {
  id: string;
  email: string;
  name?: string | null;
  role: UserRole;
  createdAt: string | Date;
  updatedAt: string | Date;
}

/**
 * Public user profile without sensitive fields.
 */
export type AuthUser = Omit<User, "password">;

/**
 * Standard Auth response from login/register/me.
 */
export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

/**
 * Standard API health response.
 */
export interface HealthResponse {
  status: "ok" | "error";
  service?: string;
  timestamp?: string;
}
