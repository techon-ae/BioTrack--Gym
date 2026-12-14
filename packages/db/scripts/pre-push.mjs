// Runs before `drizzle-kit push`. drizzle-kit 0.30 cannot read an index built on an expression
// (it fails with "Expected string, received null" and pushes nothing), so any such index left by an
// older schema is dropped here first; push then creates the index the schema defines now.
// Tables and columns removed from the schema are dropped here too, so push never stops to ask.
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
const STALE_INDEXES = [];

/** Columns an earlier schema had and nothing uses any more (their check constraints go with them). */
const REMOVED_COLUMNS = [
  { table: "organizations", column: "password_level" },
  // BioTrack Gym (phase 1): workforce and phone app settings.
  ...["payroll_currency", "attendance_lock_day", "two_step_approval", "request_emails", "assistant_enabled",
    "mobile_app_enabled", "web_punch_remark_required", "web_punch_face"].map((column) => ({ table: "organizations", column })),
  ...["latitude", "longitude", "geofence_radius_m", "allowed_ips", "punch_places"].map((column) => ({ table: "branches", column })),
  { table: "punches", column: "request_id" },
];

/**
 * Tables of modules BioTrack Gym removed (payroll, leave, requests, rules, shifts, attendance engine,
 * assistant, messages, phone notifications, face checks). Dropped here because push would stop to ask
 * about losing data. CASCADE takes their foreign keys and policies with them.
 */
const REMOVED_TABLES = [
  "payroll_loan_skips", "payroll_loans", "payroll_entry_receipts", "payroll_entries", "payroll_run_lines",
  "payroll_runs", "employee_formulas", "payroll_formulas", "employee_payment_details", "employee_salaries",
  "leave_adjustments", "leave_policies", "leave_types",
  "daily_attendances", "attendance_recalc_queue", "attendance_sweeps",
  "request_attachments", "request_histories", "requests",
  "alert_logs", "holiday_targets", "holidays", "rule_set_employees", "rule_set_departments", "rule_sets",
  "roster_days", "schedule_assignments", "shift_period_items", "shifts", "time_table_breaks", "time_tables", "break_times",
  "assistant_answers", "assistant_usage", "message_deliveries", "message_targets", "messages", "push_tokens",
  "punch_face_checks", "employee_face_consents",
];

const client = new pg.Client({ connectionString: url.replace(/[?&]schema=[^&]*/, "") });
await client.connect();
try {
  for (const table of REMOVED_TABLES) {
    await client.query(`DROP TABLE IF EXISTS public."${table}" CASCADE`);
  }
  // BioTrack Gym: employees became members. Rename every table, column, enum, index and constraint
  // whose name holds "employee" (the same word swap the schema got), so push finds them already
  // matching and never offers to drop the data. Runs once: afterwards nothing is named employee.
  await client.query(`
    DO $$
    DECLARE r record;
    BEGIN
      FOR r IN SELECT table_name FROM information_schema.tables
               WHERE table_schema = 'public' AND table_name LIKE '%employee%' LOOP
        EXECUTE format('ALTER TABLE public.%I RENAME TO %I', r.table_name, replace(r.table_name, 'employee', 'member'));
      END LOOP;
      FOR r IN SELECT table_name, column_name FROM information_schema.columns
               WHERE table_schema = 'public' AND column_name LIKE '%employee%' LOOP
        EXECUTE format('ALTER TABLE public.%I RENAME COLUMN %I TO %I', r.table_name, r.column_name, replace(r.column_name, 'employee', 'member'));
      END LOOP;
      FOR r IN SELECT t.relname AS tbl, c.conname FROM pg_constraint c
               JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace
               WHERE n.nspname = 'public' AND c.conname LIKE '%employee%' LOOP
        EXECUTE format('ALTER TABLE public.%I RENAME CONSTRAINT %I TO %I', r.tbl, r.conname, replace(r.conname, 'employee', 'member'));
      END LOOP;
      FOR r IN SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE '%employee%' LOOP
        EXECUTE format('ALTER INDEX public.%I RENAME TO %I', r.indexname, replace(r.indexname, 'employee', 'member'));
      END LOOP;
      FOR r IN SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
               WHERE n.nspname = 'public' AND t.typtype = 'e' AND t.typname LIKE '%employee%' LOOP
        EXECUTE format('ALTER TYPE public.%I RENAME TO %I', r.typname, replace(r.typname, 'employee', 'member'));
      END LOOP;
      FOR r IN SELECT s.relname FROM pg_class s JOIN pg_namespace n ON n.oid = s.relnamespace
               WHERE n.nspname = 'public' AND s.relkind = 'S' AND s.relname LIKE '%employee%' LOOP
        EXECUTE format('ALTER SEQUENCE public.%I RENAME TO %I', r.relname, replace(r.relname, 'employee', 'member'));
      END LOOP;
    END $$;
  `);
  // Saved role rights keep their module keys: employees -> members, employee_groups -> member_groups.
  for (const table of ["role_permissions", "custom_roles"]) {
    for (const [from, to] of [["employees", "members"], ["employee_groups", "member_groups"]]) {
      await client.query(
        `UPDATE public."${table}" SET permissions = (permissions - $1::text) || jsonb_build_object($2::text, permissions -> $1::text)
         WHERE permissions ? $1::text AND NOT permissions ? $2::text`,
        [from, to]
      ).catch((err) => { if (err.code !== "42P01" && err.code !== "42703") throw err; });
    }
  }
  // Phase 3: member_subscriptions.invoice_number is required. Give older rows a number first,
  // so push can add the NOT NULL without asking to empty the table.
  const { rows: subs } = await client.query("SELECT to_regclass('public.member_subscriptions') AS t");
  if (subs[0].t) {
    await client.query(`ALTER TABLE public.member_subscriptions ADD COLUMN IF NOT EXISTS invoice_number varchar(40)`);
    await client.query(`UPDATE public.member_subscriptions s SET "invoice_number" = 'MS-' || lpad(x.n::text, 6, '0') FROM (SELECT "id", row_number() OVER (PARTITION BY "organization_id" ORDER BY "created_at", "id") AS n FROM public.member_subscriptions) x WHERE s."id" = x."id" AND s."invoice_number" IS NULL`);
  }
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
