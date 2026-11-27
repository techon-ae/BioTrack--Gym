import {
  pgTable,
  uuid,
  varchar,
  integer,
  doublePrecision,
  text,
  check,
  smallint,
  boolean,
  timestamp,
  uniqueIndex,
  primaryKey,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizationStatusEnum } from "./enums";
import { superAdmins } from "./auth";
import { employees } from "./employees";

// 1. Organization (`organizations`)
export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 200 }).notNull(),
  slug: varchar("slug", { length: 63 }).notNull().unique(),
  status: organizationStatusEnum("status").default("TRIAL").notNull(),
  default_timezone: varchar("default_timezone", { length: 64 }).notNull(),
  plan_code: varchar("plan_code", { length: 50 }),
  max_branches: integer("max_branches"),
  max_employees: integer("max_employees"),
  max_devices: integer("max_devices"),
  trial_ends_at: timestamp("trial_ends_at", { withTimezone: true }),
  suspended_at: timestamp("suspended_at", { withTimezone: true }),
  cancelled_at: timestamp("cancelled_at", { withTimezone: true }),
  created_by_super_admin_id: uuid("created_by_super_admin_id").references(
    (): AnyPgColumn => superAdmins.id,
    { onDelete: "set null" }
  ),
  // Attendance lock (BioTime's lock date): from this day of each month the month before is closed. Null: off.
  attendance_lock_day: smallint("attendance_lock_day"),
  // Requests need the manager's approval first, then HR's (BioTime-style workflow). Off: one approval.
  two_step_approval: boolean("two_step_approval").default(false).notNull(),
  // How strong new passwords must be: BASIC, MEDIUM or STRONG (PASSWORD_RULES in @biometric/shared).
  password_level: varchar("password_level", { length: 10 }).default("MEDIUM").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check("organizations_lock_day_chk", sql`${table.attendance_lock_day} IS NULL OR ${table.attendance_lock_day} BETWEEN 1 AND 28`),
  check("organizations_password_level_chk", sql`${table.password_level} IN ('BASIC', 'MEDIUM', 'STRONG')`),
]);

// 2. Branch (`branches`)
export const branches = pgTable(
  "branches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 150 }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull(),
    // Punching area for web clock-in: a centre point and a radius, plus optional office IPs.
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    geofence_radius_m: integer("geofence_radius_m").default(200).notNull(),
    allowed_ips: text("allowed_ips").array().default(sql`'{}'::text[]`).notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("branches_org_name_idx").on(table.organization_id, table.name),
  ]
);

// 3. Department (`departments`)
export const departments = pgTable(
  "departments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 150 }).notNull(),
    hod_employee_id: uuid("hod_employee_id").references(
      (): AnyPgColumn => employees.id,
      { onDelete: "set null" }
    ),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("departments_branch_name_idx").on(table.branch_id, table.name),
  ]
);

// 4. Designation (`designations`)
export const designations = pgTable(
  "designations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 150 }).notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("designations_org_name_idx").on(table.organization_id, table.name),
  ]
);

// 5. DesignationDepartment (`designation_departments`)
export const designation_departments = pgTable(
  "designation_departments",
  {
    designation_id: uuid("designation_id")
      .notNull()
      .references(() => designations.id, { onDelete: "cascade" }),
    department_id: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "cascade" }),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.designation_id, table.department_id] }),
  ]
);

// 6. DesignationBranch (`designation_branches`)
export const designation_branches = pgTable(
  "designation_branches",
  {
    designation_id: uuid("designation_id")
      .notNull()
      .references(() => designations.id, { onDelete: "cascade" }),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.designation_id, table.branch_id] }),
  ]
);

export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
export type Branch = typeof branches.$inferSelect;
export type NewBranch = typeof branches.$inferInsert;
export type Department = typeof departments.$inferSelect;
export type NewDepartment = typeof departments.$inferInsert;
export type Designation = typeof designations.$inferSelect;
export type NewDesignation = typeof designations.$inferInsert;
export type DesignationDepartment = typeof designation_departments.$inferSelect;
export type NewDesignationDepartment = typeof designation_departments.$inferInsert;
export type DesignationBranch = typeof designation_branches.$inferSelect;
export type NewDesignationBranch = typeof designation_branches.$inferInsert;

