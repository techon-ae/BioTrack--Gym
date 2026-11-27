import { pgTable, uuid, varchar, smallint, integer, text, boolean, timestamp, date, jsonb, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizations, branches, departments } from "./organizations";
import { employee_groups } from "./employees";
import { users } from "./auth";

// A report sent by itself on a timer, by email, FTP or SFTP. Timing and dates: report-schedules.ts in
// @biometric/shared. A schedule limited to a branch, department or group is removed with it, never widened.
export const report_schedules = pgTable(
  "report_schedules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 80 }).notNull(),
    report_kind: varchar("report_kind", { length: 40 }).notNull(),
    format: varchar("format", { length: 4 }).notNull(),
    frequency: varchar("frequency", { length: 10 }).notNull(),
    weekday: smallint("weekday"),
    month_day: smallint("month_day"),
    // "HH:MM" in the company time zone.
    send_time: varchar("send_time", { length: 5 }).notNull(),
    period: varchar("period", { length: 16 }).notNull(),
    branch_id: uuid("branch_id").references(() => branches.id, { onDelete: "cascade" }),
    department_id: uuid("department_id").references(() => departments.id, { onDelete: "cascade" }),
    group_id: uuid("group_id").references(() => employee_groups.id, { onDelete: "cascade" }),
    hidden_columns: jsonb("hidden_columns").$type<string[]>().default([]).notNull(),
    destination: varchar("destination", { length: 5 }).notNull(),
    emails: jsonb("emails").$type<string[]>().default([]).notNull(),
    // FTP and SFTP server.
    host: varchar("host", { length: 253 }),
    port: integer("port"),
    username: varchar("username", { length: 100 }),
    // AES-256-GCM, never returned by the API.
    password_encrypted: text("password_encrypted"),
    directory: varchar("directory", { length: 300 }),
    // FTP over TLS (FTPS).
    ftp_secure: boolean("ftp_secure").default(true).notNull(),
    // SFTP: the server's key fingerprint seen at the first delivery; a different one later is refused.
    host_fingerprint: varchar("host_fingerprint", { length: 100 }),
    is_active: boolean("is_active").default(true).notNull(),
    // The company date this schedule was last claimed for, so it sends once a day.
    last_run_on: date("last_run_on"),
    last_run_at: timestamp("last_run_at", { withTimezone: true }),
    // SENT or FAILED.
    last_status: varchar("last_status", { length: 6 }),
    last_error: text("last_error"),
    attempts: smallint("attempts").default(0).notNull(),
    retry_after: timestamp("retry_after", { withTimezone: true }),
    created_by_user_id: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("report_schedules_org_idx").on(table.organization_id),
    check(
      "report_schedules_timing_chk",
      sql`(${table.frequency} <> 'WEEKLY' OR ${table.weekday} BETWEEN 0 AND 6) AND (${table.frequency} <> 'MONTHLY' OR ${table.month_day} BETWEEN 1 AND 31)`
    ),
    check(
      "report_schedules_target_chk",
      sql`${table.destination} = 'EMAIL' OR (${table.host} IS NOT NULL AND ${table.port} BETWEEN 1 AND 65535 AND ${table.username} IS NOT NULL)`
    ),
  ]
);

export type ReportScheduleRow = typeof report_schedules.$inferSelect;
