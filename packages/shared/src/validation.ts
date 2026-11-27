import { z } from "zod";

/**
 * Zod validation schemas for BioCloud-style Authentication.
 */
/** Why this is not a usable email address, in plain English; null when it is fine. */
export function emailProblem(value: string): string | null {
  const email = value.trim();
  if (!email) return "Email is required";
  return z.string().email().safeParse(email).success ? null : "Enter a valid email address, like name@company.com";
}

export const loginSchema = z.object({
  /** The email address. */
  identifier: z.string().trim().superRefine((value, context) => {
    const problem = emailProblem(value);
    if (problem) context.addIssue({ code: "custom", message: problem });
  }),
  password: z.string().superRefine((value, context) => {
    if (!value) context.addIssue({ code: "custom", message: "Password is required" });
    else if (value.length < 6) context.addIssue({ code: "custom", message: "The password has at least 6 characters" });
  }),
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
