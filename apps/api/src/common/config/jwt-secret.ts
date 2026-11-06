import type { ConfigService } from "@nestjs/config";

/** Development-only fallback. Never used when NODE_ENV=production. */
const DEV_JWT_SECRET = "biometric-mphasis-super-secret-jwt-key-dev";

/**
 * Single source of truth for the JWT signing secret (used by both the tenant
 * and super-admin auth realms). In production a missing JWT_SECRET is a startup
 * error instead of silently falling back to a publicly known value.
 */
export function getJwtSecret(config: ConfigService): string {
  const secret = config.get<string>("JWT_SECRET");
  if (secret) return secret;

  if (config.get<string>("NODE_ENV") === "production") {
    throw new Error("JWT_SECRET must be set when NODE_ENV=production.");
  }
  return DEV_JWT_SECRET;
}
