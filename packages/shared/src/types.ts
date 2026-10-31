import type { UserRole } from "./enums.js";

/**
 * User entity representation (all fields from the database row, minus password).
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
 * Standard Auth response from login/register (cookie-based, no token in body).
 */
export interface AuthResponse {
  message: string;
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
