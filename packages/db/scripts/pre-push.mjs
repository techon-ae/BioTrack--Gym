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

/**
 * Holidays used to belong to a rule set; now each lists who it is for. Moved here, before push, which
 * would otherwise drop the old column and with it the knowledge of who each holiday was for. The new
 * table is written exactly as drizzle-kit writes it, so push finds nothing left to change. A holiday of a
 * rule set that was switched off reached nobody, and stays that way (a list with no names).
 * A database from before personal rule sets has neither their table nor their scope to copy from.
 */
const holidaysGetTargets = (hasPersonalSets) => `
  ALTER TABLE public.holidays ADD COLUMN IF NOT EXISTS applies_to character varying(12) DEFAULT 'ALL' NOT NULL;
  ALTER TABLE public.holidays DROP CONSTRAINT IF EXISTS holidays_applies_to_chk;
  ALTER TABLE public.holidays ADD CONSTRAINT holidays_applies_to_chk CHECK (applies_to IN ('ALL', 'DEPARTMENTS', 'GROUPS', 'EMPLOYEES'));
  CREATE TABLE IF NOT EXISTS public.holiday_targets (
    id uuid DEFAULT gen_random_uuid() NOT NULL CONSTRAINT holiday_targets_pkey PRIMARY KEY,
    organization_id uuid NOT NULL CONSTRAINT holiday_targets_organization_id_organizations_id_fk REFERENCES public.organizations(id) ON DELETE CASCADE,
    holiday_id uuid NOT NULL CONSTRAINT holiday_targets_holiday_id_holidays_id_fk REFERENCES public.holidays(id) ON DELETE CASCADE,
    department_id uuid CONSTRAINT holiday_targets_department_id_departments_id_fk REFERENCES public.departments(id) ON DELETE CASCADE,
    employee_group_id uuid CONSTRAINT holiday_targets_employee_group_id_employee_groups_id_fk REFERENCES public.employee_groups(id) ON DELETE CASCADE,
    employee_id uuid CONSTRAINT holiday_targets_employee_id_employees_id_fk REFERENCES public.employees(id) ON DELETE CASCADE,
    CONSTRAINT holiday_targets_one_chk CHECK (num_nonnulls(department_id, employee_group_id, employee_id) = 1)
  );
  CREATE UNIQUE INDEX IF NOT EXISTS holiday_targets_department_idx ON public.holiday_targets (holiday_id, department_id);
  CREATE UNIQUE INDEX IF NOT EXISTS holiday_targets_group_idx ON public.holiday_targets (holiday_id, employee_group_id);
  CREATE UNIQUE INDEX IF NOT EXISTS holiday_targets_employee_idx ON public.holiday_targets (holiday_id, employee_id);
  CREATE INDEX IF NOT EXISTS holiday_targets_org_idx ON public.holiday_targets (organization_id);

  UPDATE public.holidays h SET applies_to = CASE
      WHEN r.scope = 'GLOBAL' THEN 'ALL'
      WHEN NOT r.is_active THEN 'EMPLOYEES'
      WHEN r.scope = 'DEPARTMENT' THEN 'DEPARTMENTS'
      WHEN r.scope = 'GROUP' THEN 'GROUPS'
      ELSE 'EMPLOYEES' END
    FROM public.rule_sets r WHERE r.id = h.rule_set_id;
  INSERT INTO public.holiday_targets (organization_id, holiday_id, department_id)
    SELECT h.organization_id, h.id, d.department_id FROM public.holidays h
    JOIN public.rule_sets r ON r.id = h.rule_set_id AND r.is_active AND r.scope = 'DEPARTMENT'
    JOIN public.rule_set_departments d ON d.rule_set_id = r.id;
  INSERT INTO public.holiday_targets (organization_id, holiday_id, employee_group_id)
    SELECT h.organization_id, h.id, r.employee_group_id FROM public.holidays h
    JOIN public.rule_sets r ON r.id = h.rule_set_id AND r.is_active AND r.scope = 'GROUP' AND r.employee_group_id IS NOT NULL;
  ${
    hasPersonalSets
      ? `INSERT INTO public.holiday_targets (organization_id, holiday_id, employee_id)
    SELECT h.organization_id, h.id, e.employee_id FROM public.holidays h
    JOIN public.rule_sets r ON r.id = h.rule_set_id AND r.is_active AND r.scope::text = 'EMPLOYEE'
    JOIN public.rule_set_employees e ON e.rule_set_id = r.id;`
      : ""
  }

  ALTER TABLE public.holidays DROP COLUMN rule_set_id;
  CREATE INDEX IF NOT EXISTS holidays_org_start_idx ON public.holidays (organization_id, start_date);

  -- Holidays for everyone now reach people with their own rules too: work their recent days out again
  -- (62 days back, as far as the attendance engine reaches by default).
  INSERT INTO public.attendance_recalc_queue (organization_id, employee_id, work_date)
    SELECT DISTINCT e.organization_id, e.id, d::date
    FROM public.holidays h
    JOIN public.employees e ON e.organization_id = h.organization_id
    CROSS JOIN generate_series(GREATEST(h.start_date, current_date - 62), LEAST(h.end_date, current_date + 1), interval '1 day') AS d
    WHERE h.applies_to = 'ALL' AND (e.join_date IS NULL OR d::date >= e.join_date) AND (e.end_date IS NULL OR d::date <= e.end_date)
  ON CONFLICT (employee_id, work_date) DO UPDATE
    SET queued_at = clock_timestamp(), not_before = now(), attempts = 0, last_error = NULL;
`;

const client = new pg.Client({ connectionString: url.replace(/[?&]schema=[^&]*/, "") });
await client.connect();
try {
  const { rowCount: oldHolidays } = await client.query(
    "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'holidays' AND column_name = 'rule_set_id'"
  );
  if (oldHolidays) {
    const { rows } = await client.query("SELECT to_regclass('public.rule_set_employees') IS NOT NULL AS present");
    // One query string runs as one transaction: all of it, or nothing.
    await client.query(holidaysGetTargets(rows[0].present));
    console.log("pre-push: holidays now list who they are for");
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
