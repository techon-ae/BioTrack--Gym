import * as bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { createDbConnection } from "./client";

// Auto-load .env if present and not already provided
if (!process.env.DATABASE_URL) {
  const envCandidates = [
    path.resolve(process.cwd(), "apps/api/.env"),
    path.resolve(process.cwd(), "../../apps/api/.env"),
    path.resolve(__dirname, "../../apps/api/.env"),
  ];
  for (const p of envCandidates) {
    if (fs.existsSync(p) && typeof (process as any).loadEnvFile === "function") {
      (process as any).loadEnvFile(p);
      break;
    }
  }
}
import { organizations, superAdmins, rule_sets } from "./schema";
import { asc, sql } from "drizzle-orm";
import { defaultGlobalRuleSet } from "./rules-defaults";
import { seedDemoCompany } from "./seed-demo";
import { errorText } from "./errors";

type Db = ReturnType<typeof createDbConnection>;

/**
 * The first Super Admin, from SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD. Once one exists nothing is
 * changed, so running this on every deploy never resets a password.
 */
async function ensureSuperAdmin(db: Db, demo: boolean): Promise<string> {
  const [existing] = await db
    .select({ id: superAdmins.id, email: superAdmins.email })
    .from(superAdmins)
    .orderBy(asc(superAdmins.created_at))
    .limit(1);
  if (existing) {
    console.log(`Super Admin already exists (${existing.email}); left as it is.`);
    return existing.id;
  }

  const email = (process.env.SUPER_ADMIN_EMAIL || (demo ? "superadmin@mphasis.com" : "")).trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD || (demo ? "admin123" : "");
  if (!email || !password) {
    throw new Error("There is no Super Admin yet. Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD, then run the seed again.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("SUPER_ADMIN_EMAIL is not an email address.");
  if (password.length < 6 || Buffer.byteLength(password) > 72) {
    throw new Error("SUPER_ADMIN_PASSWORD must be at least 6 characters and at most 72 bytes.");
  }

  const [created] = await db
    .insert(superAdmins)
    .values({ name: "System Super Admin", email, password_hash: await bcrypt.hash(password, 10), is_active: true })
    .returning({ id: superAdmins.id });
  console.log(`Created Super Admin: ${email}`);
  return created.id;
}

/** Every company has one GLOBAL rule set; this adds it to any company that lacks one. */
async function ensureGlobalRuleSets(db: Db) {
  const missing = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(
      sql`NOT EXISTS (SELECT 1 FROM ${rule_sets} WHERE ${rule_sets.organization_id} = ${organizations.id} AND ${rule_sets.scope} = 'GLOBAL')`
    );
  if (missing.length === 0) return;
  await db
    .insert(rule_sets)
    .values(missing.map((o) => defaultGlobalRuleSet(o.id)))
    .onConflictDoNothing();
  console.log(`Created GLOBAL rule set for ${missing.length} company(ies)`);
}

/**
 * Prepares a database. On its own it creates only the Super Admin: companies are added in the Super
 * Admin console. With `--demo` (local testing) it also creates the demo company and its logins.
 */
async function runSeed() {
  const demo = process.argv.includes("--demo");
  try {
    const db = createDbConnection();
    const superAdminId = await ensureSuperAdmin(db, demo);
    if (demo) await seedDemoCompany(db, superAdminId);
    await ensureGlobalRuleSets(db);
    process.exit(0);
  } catch (error) {
    console.error("Database seeding failed:", errorText(error));
    process.exit(1);
  }
}

runSeed();
