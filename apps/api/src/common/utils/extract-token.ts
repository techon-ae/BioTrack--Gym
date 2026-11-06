import * as crypto from "crypto";
import type { Request } from "express";

/** Reads the JWT from the given HttpOnly cookie, falling back to a Bearer header. */
export function extractToken(req: Request | undefined, cookieName: string): string | null {
  const fromCookie = req?.cookies?.[cookieName];
  if (fromCookie) return fromCookie;

  const authHeader = req?.headers?.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.substring(7);
  }
  return null;
}

/** SHA-256 hex digest stored in `sessions.token_hash`. */
export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
