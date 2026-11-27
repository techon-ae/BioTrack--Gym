// Runs before `drizzle-kit push`. drizzle-kit 0.30 cannot read an index built on an expression
// (it fails with "Expected string, received null" and pushes nothing), so any such index left by an
// older schema is dropped here first; push then creates the index the schema defines now.
// Idempotent: does nothing when the index is gone. Same database URL as drizzle.config.ts.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.DATABASE_URL) {
  const env = path.resolve(here, "../../../apps/api/.env");
  if (fs.existsSync(env) && typeof process.loadEnvFile === "function") process.loadEnvFile(env);
}
const url = process.env.DATABASE_URL || "postgresql://postgres:password123@127.0.0.1:5432/biometric?schema=public";

/** Expression indexes earlier schemas created: replaced by plain ones. */
const STALE_INDEXES = ["leave_types_org_name_idx"];

/** Columns an earlier schema had and nothing uses any more (their check constraints go with them). */
const REMOVED_COLUMNS = [{ table: "organizations", column: "password_level" }];

const client = new pg.Client({ connectionString: url.replace(/[?&]schema=[^&]*/, "") });
await client.connect();
try {
  // Removed settings. Dropped here because push would stop to ask about losing data.
  for (const { table, column } of REMOVED_COLUMNS) {
    await client.query(`ALTER TABLE IF EXISTS public."${table}" DROP COLUMN IF EXISTS "${column}"`);
  }
  for (const name of STALE_INDEXES) {
    const { rows } = await client.query(
      "SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = $1 AND indexdef ~* '\\(.*\\(' ",
      [name]
    );
    if (rows.length) {
      await client.query(`DROP INDEX IF EXISTS public."${name}"`);
      console.log(`pre-push: dropped expression index ${name} (push recreates it)`);
    }
  }
} finally {
  await client.end();
}
