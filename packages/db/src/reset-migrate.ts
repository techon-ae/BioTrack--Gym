import { Client } from "pg";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const connectionString =
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgres@localhost:5432/biometric";

  console.log("Connecting to PostgreSQL to apply updated schema...");
  const client = new Client({ connectionString });
  await client.connect();

  try {
    console.log("Resetting public schema...");
    await client.query("DROP SCHEMA IF EXISTS public CASCADE;");
    await client.query("CREATE SCHEMA public;");
    await client.query("GRANT ALL ON SCHEMA public TO postgres;");
    await client.query("GRANT ALL ON SCHEMA public TO public;");

    const sqlFilePath = path.join(
      __dirname,
      "..",
      "drizzle",
      "0000_romantic_tyger_tiger.sql"
    );
    console.log(`Reading SQL file: ${sqlFilePath}`);
    const fullSql = fs.readFileSync(sqlFilePath, "utf-8");

    // Split by statement breakpoints
    const statements = fullSql
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    console.log(`Executing ${statements.length} statements...`);
    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i];
      try {
        await client.query(stmt);
      } catch (err: any) {
        console.error(`Error executing statement #${i + 1}:`, stmt.substring(0, 100));
        throw err;
      }
    }

    console.log("✅ All SQL statements executed successfully.");

    // Record the migration where drizzle-kit keeps its journal (the "drizzle" schema).
    // A copy in "public" is not part of the app schema, so `db:push` tries to drop its
    // sequence, fails, and leaves the rest of the push unapplied.
    await client.query(`CREATE SCHEMA IF NOT EXISTS drizzle;`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS drizzle."__drizzle_migrations" (
        id SERIAL PRIMARY KEY,
        hash text NOT NULL,
        created_at bigint
      );
    `);
    await client.query(`
      INSERT INTO drizzle."__drizzle_migrations" (hash, created_at)
      VALUES ('0000_romantic_tyger_tiger', 1793613700000);
    `);
    console.log("✅ Recorded migration in __drizzle_migrations.");
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error("Migration failed:", e);
  process.exit(1);
});

