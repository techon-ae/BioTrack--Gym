import { z } from "zod";

/**
 * Zod validation schemas for BioCloud-style Authentication.
 */
export const loginSchema = z.object({
  /** An email address or a username. */
  identifier: z.string().trim().min(1, "Email or username is required"),
  password: z.string().min(1, "Password is required"),
  /** The company picked, when the details fit accounts in more than one. */
  companyId: z.string().optional(),
  rememberMe: z.boolean().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;

/** A company to pick when the sign-in details fit accounts in more than one. */
export interface CompanyChoice {
  companyId: string;
  name: string;
}

/**
 * Shared pagination schema.
 */
export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export type PaginationInput = z.infer<typeof paginationSchema>;
