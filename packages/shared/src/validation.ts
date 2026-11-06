import { z } from "zod";

/**
 * Zod validation schemas for BioCloud-style Authentication.
 */
export const loginSchema = z.object({
  corporateId: z.string().trim().min(1, "Corporate ID is required"),
  identifier: z.string().trim().min(1, "Username or email is required"),
  password: z.string().min(1, "Password is required"),
  rememberMe: z.boolean().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;

/**
 * Shared pagination schema.
 */
export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export type PaginationInput = z.infer<typeof paginationSchema>;
