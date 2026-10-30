import { z } from "zod";
import { UserRole } from "./enums.js";

/**
 * Zod validation schemas for Authentication.
 */
export const loginSchema = z.object({
  email: z.string().trim().email("Please provide a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  email: z.string().trim().email("Please provide a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z
    .enum([UserRole.ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE])
    .default(UserRole.EMPLOYEE),
});

export type RegisterInput = z.infer<typeof registerSchema>;

/**
 * Shared pagination schema.
 */
export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export type PaginationInput = z.infer<typeof paginationSchema>;
