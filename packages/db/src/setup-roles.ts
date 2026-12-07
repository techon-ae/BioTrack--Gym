import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";

/**
 * Idempotent database hardening, run as the database owner after `db:push`:
 *  1. creates the runtime roles (`app` obeys RLS, `super_admin` bypasses it),
 *  2. grants them table privileges,
 *  3. enables + forces row-level security on EVERY table with an `organization_id`
 *     column, so isolation does not depend on a hand-maintained migration.
 *
 * Policy semantics: when the connection has not set `app.organization_id` (login,
 * super-admin) all rows are visible; once the API sets it for an authenticated
 * request, only that organization's rows are.
 */
const sqlLiteral = (value: string) => `'${value.replace(/'/g, "''")}'`;

async function setupRoles() {
  // The same database as `db:push`: the API's .env unless the URL is already set.
  const env = path.resolve(__dirname, "../../../apps/api/.env");
  if (!process.env.DATABASE_URL && fs.existsSync(env)) process.loadEnvFile(env);
  const client = new Client({
    connectionString:
      process.env.DATABASE_URL ||
      "postgresql://postgres:password123@127.0.0.1:5432/biometric",
  });
  await client.connect();

  const appPassword = process.env.APP_DB_PASSWORD || "app_password_123";
  const superAdminPassword = process.env.SUPER_ADMIN_DB_PASSWORD || "super_admin_pass_123";
  const purgePassword = process.env.PURGE_DB_PASSWORD || "purge_password_123";

  try {
    // 1. Roles (password is also (re)applied so APP_DB_PASSWORD changes take effect)
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app') THEN
          CREATE ROLE app WITH LOGIN NOBYPASSRLS;
        END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'super_admin') THEN
          CREATE ROLE super_admin WITH LOGIN BYPASSRLS;
        END IF;
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'purge') THEN
          CREATE ROLE purge WITH LOGIN;
        END IF;
      END
      $$;
    `);
    await client.query(`ALTER ROLE app WITH PASSWORD ${sqlLiteral(appPassword)}`);
    await client.query(`ALTER ROLE super_admin WITH PASSWORD ${sqlLiteral(superAdminPassword)}`);
    await client.query(`ALTER ROLE purge WITH PASSWORD ${sqlLiteral(purgePassword)}`);

    // 2. Privileges
    await client.query(`
      GRANT USAGE ON SCHEMA public TO app, super_admin, purge;
      GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO app, super_admin, purge;
      GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO app, super_admin, purge;
      GRANT ALL PRIVILEGES ON ALL ROUTINES IN SCHEMA public TO app, super_admin, purge;

      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO app, super_admin, purge;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO app, super_admin, purge;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO app, super_admin, purge;
    `);

    // 3. Row-level security on every tenant table
    const { rows } = await client.query<{ table_name: string }>(`
      SELECT c.table_name
      FROM information_schema.columns c
      JOIN information_schema.tables t
        ON t.table_schema = c.table_schema AND t.table_name = c.table_name
      WHERE c.table_schema = 'public'
        AND c.column_name = 'organization_id'
        AND t.table_type = 'BASE TABLE'
      ORDER BY c.table_name
    `);

    for (const { table_name: table } of rows) {
      const policy = `tenant_isolation_${table}`;
      await client.query(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
      await client.query(`ALTER TABLE "${table}" FORCE ROW LEVEL SECURITY`);
      await client.query(`DROP POLICY IF EXISTS "${policy}" ON "${table}"`);
      await client.query(`
        CREATE POLICY "${policy}" ON "${table}" FOR ALL
        USING (
          NULLIF(current_setting('app.organization_id', true), '') IS NULL
          OR organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid
        )
      `);
    }

    // 4. Punches are append-only: no DELETE, and UPDATE may only change employee_id
    //    (linking a punch to an employee). The `purge` role may delete (company purge).
    await client.query(`
      CREATE OR REPLACE FUNCTION punches_append_only() RETURNS trigger AS $fn$
      BEGIN
        IF TG_OP = 'DELETE' THEN
          IF current_user = 'purge' THEN RETURN OLD; END IF;
          RAISE EXCEPTION 'punches are append-only: DELETE is not allowed';
        END IF;
        IF (to_jsonb(NEW) - 'employee_id') IS DISTINCT FROM (to_jsonb(OLD) - 'employee_id') THEN
          RAISE EXCEPTION 'punches are append-only: only employee_id may be updated';
        END IF;
        RETURN NEW;
      END
      $fn$ LANGUAGE plpgsql
    `);
    await client.query(`DROP TRIGGER IF EXISTS punches_append_only_trg ON punches`);
    await client.query(`
      CREATE TRIGGER punches_append_only_trg
      BEFORE UPDATE OR DELETE ON punches
      FOR EACH ROW EXECUTE FUNCTION punches_append_only()
    `);

    // 5. Requests (Approvals). `db:push` cannot create these, so they are (re)applied here.
    //    a. One employee cannot have two PENDING/APPROVED leaves that overlap. '[)' so a leave
    //       ending at midnight does not clash with one starting at that midnight.
    await client.query(`CREATE EXTENSION IF NOT EXISTS btree_gist`);
    // The first migration added an older '[]' version that makes back-to-back leaves clash.
    await client.query(`ALTER TABLE requests DROP CONSTRAINT IF EXISTS no_overlapping_leaves`);
    await client.query(`ALTER TABLE requests DROP CONSTRAINT IF EXISTS requests_no_overlapping_leave`);
    await client.query(`
      ALTER TABLE requests ADD CONSTRAINT requests_no_overlapping_leave
      EXCLUDE USING gist (employee_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&)
      WHERE (type = 'LEAVE' AND status IN ('PENDING', 'APPROVED'))
    `);
    //    b. The person deciding must not be the employee the request is for.
    await client.query(`
      CREATE OR REPLACE FUNCTION requests_approver_check() RETURNS trigger AS $fn$
      BEGIN
        IF NEW.decided_by_user_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM users u WHERE u.id = NEW.decided_by_user_id AND u.employee_id = NEW.employee_id
        ) THEN
          RAISE EXCEPTION 'An approver cannot decide their own request' USING ERRCODE = 'check_violation';
        END IF;
        RETURN NEW;
      END
      $fn$ LANGUAGE plpgsql
    `);
    // Older databases carry the same check from the first migration under another name.
    await client.query(`DROP TRIGGER IF EXISTS trg_check_request_approver ON requests`);
    await client.query(`DROP FUNCTION IF EXISTS check_request_approver()`);
    await client.query(`DROP TRIGGER IF EXISTS requests_approver_trg ON requests`);
    await client.query(`
      CREATE TRIGGER requests_approver_trg
      BEFORE INSERT OR UPDATE ON requests
      FOR EACH ROW EXECUTE FUNCTION requests_approver_check()
    `);
    //    c. Request history is append-only. A delete is allowed only for the purge role, or
    //       when its request is being deleted too (a cascade runs as the table owner, so a
    //       company purge would otherwise be blocked).
    await client.query(`
      CREATE OR REPLACE FUNCTION request_histories_append_only() RETURNS trigger AS $fn$
      BEGIN
        IF TG_OP = 'DELETE' AND (
          current_user = 'purge' OR NOT EXISTS (SELECT 1 FROM requests r WHERE r.id = OLD.request_id)
        ) THEN
          RETURN OLD;
        END IF;
        RAISE EXCEPTION 'request history is append-only';
      END
      $fn$ LANGUAGE plpgsql
    `);
    await client.query(`DROP TRIGGER IF EXISTS request_histories_append_only_trg ON request_histories`);
    await client.query(`
      CREATE TRIGGER request_histories_append_only_trg
      BEFORE UPDATE OR DELETE ON request_histories
      FOR EACH ROW EXECUTE FUNCTION request_histories_append_only()
    `);

    // 6. roster_days is the locked record of finished days (what payroll reads): it can never be
    //    changed or deleted. Only the `purge` role may delete (company purge).
    await client.query(`
      CREATE OR REPLACE FUNCTION roster_days_locked() RETURNS trigger AS $fn$
      BEGIN
        IF current_user = 'purge' THEN
          IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
          RETURN NEW;
        END IF;
        RAISE EXCEPTION 'roster_days is a locked record: % is not allowed', TG_OP;
      END
      $fn$ LANGUAGE plpgsql
    `);
    await client.query(`DROP TRIGGER IF EXISTS roster_days_locked_trg ON roster_days`);
    await client.query(`
      CREATE TRIGGER roster_days_locked_trg
      BEFORE UPDATE OR DELETE ON roster_days
      FOR EACH ROW EXECUTE FUNCTION roster_days_locked()
    `);

    console.log(`Roles configured; row-level security applied to ${rows.length} tables.`);
  } finally {
    await client.end();
  }
}

setupRoles().catch((err) => {
  console.error(err);
  process.exit(1);
});
