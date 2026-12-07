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
  numeric,
  date,
  uniqueIndex,
  primaryKey,
  type AnyPgColumn, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizationStatusEnum } from "./enums";
import { superAdmins } from "./auth";
import { employees } from "./employees";
import { bytea } from "./columns";

// 1. Organization (`organizations`)
export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 200 }).notNull(),
  slug: varchar("slug", { length: 63 }).notNull().unique(),
  status: organizationStatusEnum("status").default("TRIAL").notNull(),
  default_timezone: varchar("default_timezone", { length: 64 }).notNull(),
  // Company profile, edited by the company admin: shown on reports and emails.
  address: varchar("address", { length: 300 }),
  city: varchar("city", { length: 100 }),
  country: varchar("country", { length: 100 }),
  phone: varchar("phone", { length: 30 }),
  contact_email: varchar("contact_email", { length: 200 }),
  website: varchar("website", { length: 200 }),
  plan_code: varchar("plan_code", { length: 50 }),
  max_branches: integer("max_branches"),
  max_employees: integer("max_employees"),
  max_devices: integer("max_devices"),
  trial_ends_at: timestamp("trial_ends_at", { withTimezone: true }),
  suspended_at: timestamp("suspended_at", { withTimezone: true }),
  // Set by the Super Admin: the last day the company may use the app (null: no end), and what it pays.
  valid_until: date("valid_until"),
  price: numeric("price", { precision: 10, scale: 2 }),
  currency: varchar("currency", { length: 3 }).default("AED").notNull(),
  // Currency salaries are in. Null: the same as `currency` (the one the company is billed in).
  payroll_currency: varchar("payroll_currency", { length: 3 }),
  // Suspended automatically because valid_until passed: moving the date forward reactivates it by itself.
  suspended_for_expiry: boolean("suspended_for_expiry").default(false).notNull(),
  // Each holds the end date it was done for (warning 14 days before, 3 days before, suspension).
  expiry_warned_early_for: date("expiry_warned_early_for"),
  expiry_warned_late_for: date("expiry_warned_late_for"),
  expiry_handled_for: date("expiry_handled_for"),
  cancelled_at: timestamp("cancelled_at", { withTimezone: true }),
  created_by_super_admin_id: uuid("created_by_super_admin_id").references(
    (): AnyPgColumn => superAdmins.id,
    { onDelete: "set null" }
  ),
  // Attendance lock (BioTime's lock date): from this day of each month the month before is closed. Null: off.
  attendance_lock_day: smallint("attendance_lock_day"),
  // Requests need the manager's approval first, then HR's (BioTime-style workflow). Off: one approval.
  two_step_approval: boolean("two_step_approval").default(false).notNull(),
  // Email approvers about waiting requests and the employee about the decision (needs SMTP on the server).
  request_emails: boolean("request_emails").default(true).notNull(),
  // The company admin allowed the AI assistant, which sends the data it needs to Google Gemini.
  assistant_enabled: boolean("assistant_enabled").default(false).notNull(),
  // The Super Admin gave the company the phone app (sign-in on phones and punching from the app).
  mobile_app_enabled: boolean("mobile_app_enabled").default(false).notNull(),
    // A note must be written with every app punch (company admin).
    web_punch_remark_required: boolean("web_punch_remark_required").default(false).notNull(),
  // Punches from the app need a face check against the employee's HR photo (needs the face service).
  web_punch_face: boolean("web_punch_face").default(false).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check("organizations_lock_day_chk", sql`${table.attendance_lock_day} IS NULL OR ${table.attendance_lock_day} BETWEEN 1 AND 28`),
]);

// 1b. OrganizationLogo (`organization_logos`): one PNG or JPEG per company, kept apart so company rows stay small.
export const organization_logos = pgTable("organization_logos", {
  organization_id: uuid("organization_id")
    .primaryKey()
    .references((): AnyPgColumn => organizations.id, { onDelete: "cascade" }),
  content_type: varchar("content_type", { length: 20 }).notNull(),
  data: bytea("data").notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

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
    // More places this branch's people may punch at from the app: [{name, lat, lng, radiusM}].
    punch_places: jsonb("punch_places").$type<{ name: string; lat: number; lng: number; radiusM: number }[]>().default(sql`'[]'::jsonb`).notNull(),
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

