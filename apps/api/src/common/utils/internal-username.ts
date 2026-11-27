import { randomBytes } from "node:crypto";

/** The width of `users.username`. */
const MAX_LENGTH = 100;

/**
 * Accounts sign in with their email. The table still requires a `username`, so it holds the email, cut and
 * made distinct when the address is longer than the column.
 */
export function usernameFor(email: string): string {
  const value = email.trim().toLowerCase();
  return value.length <= MAX_LENGTH ? value : `${value.slice(0, MAX_LENGTH - 9)}-${randomBytes(4).toString("hex")}`;
}
