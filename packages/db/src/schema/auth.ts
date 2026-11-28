import {
  pgTable,
  uuid,
  varchar,
  integer,
  boolean,
  timestamp,
  bigserial,
  jsonb,
  index,
  uniqueIndex,
  check,
  type AnyPgColumn,
  text,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { roleEnum, accessScopeEnum } from "./enums";
import { organizations, branches, departments } from "./organizations";
import { employees, employee_groups } from "./employees";

// 10. SuperAdmin (`super_admins`)
export const superAdmins = pgTable("super_admins", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 150 }).notNull(),
  email: varchar("email", { length: 200 }).notNull().unique(),
  password_hash: varchar("password_hash", { length: 255 }).notNull(),
  is_active: boolean("is_active").default(true).notNull(),
  failed_login_count: integer("failed_login_count").default(0).notNull(),
  locked_until: timestamp("locked_until", { withTimezone: true }),
  last_login_at: timestamp("last_login_at", { withTimezone: true }),
  // Raised on sign-out: tokens carrying an older number stop working.
  token_version: integer("token_version").default(0).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// Backwards-compatibility alias
export const platformAdmins = superAdmins;

// 11. User (`users`)
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references((): AnyPgColumn => organizations.id, { onDelete: "cascade" }),
    username: varchar("username", { length: 100 }).notNull(),
    password_hash: varchar("password_hash", { length: 255 }).notNull(),
    email: varchar("email", { length: 200 }),
    role: roleEnum("role").notNull(),
    employee_id: uuid("employee_id").references((): AnyPgColumn => employees.id, {
      onDelete: "set null",
    }),
    branch_id: uuid("branch_id").references((): AnyPgColumn => branches.id, {
      onDelete: "set null",
    }),
    // A company-made role: permissions come from it. `role` then holds the built-in role
    // matching the account's data access (roleForAccessKind), for older role-based screens.
    custom_role_id: uuid("custom_role_id").references((): AnyPgColumn => custom_roles.id, {
      onDelete: "restrict",
    }),
    // Whose data the account sees. Null = its role's default (defaultAccessKind), so older
    // accounts keep working. Chosen branches/departments/groups live in user_access_items.
    access_scope: accessScopeEnum("access_scope"),
    // How this person wants times shown in the app: "12h" or "24h" (Settings > Display).
    time_format: varchar("time_format", { length: 3 }).default("12h").notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    failed_login_count: integer("failed_login_count").default(0).notNull(),
    locked_until: timestamp("locked_until", { withTimezone: true }),
    password_changed_at: timestamp("password_changed_at", { withTimezone: true }),
    // Two-step sign-in: the authenticator secret (encrypted; on only once `totp_enabled_at` is set), the
    // newest time step used (a code never works twice) and the hashes of unused recovery codes.
    totp_secret: text("totp_secret"),
    totp_enabled_at: timestamp("totp_enabled_at", { withTimezone: true }),
    totp_last_step: integer("totp_last_step"),
    totp_recovery_hashes: jsonb("totp_recovery_hashes").$type<string[]>(),
    last_login_at: timestamp("last_login_at", { withTimezone: true }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("users_org_username_idx").on(table.organization_id, table.username),
    uniqueIndex("users_org_email_idx").on(table.organization_id, table.email),
    index("users_custom_role_idx").on(table.custom_role_id),
  ]
);

// The branches, departments or groups an account with chosen data access covers.
// Exactly one target per row; deleting the target removes the row.
export const user_access_items = pgTable(
  "user_access_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references((): AnyPgColumn => organizations.id, { onDelete: "cascade" }),
    user_id: uuid("user_id")
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
    branch_id: uuid("branch_id").references((): AnyPgColumn => branches.id, { onDelete: "cascade" }),
    department_id: uuid("department_id").references((): AnyPgColumn => departments.id, { onDelete: "cascade" }),
    employee_group_id: uuid("employee_group_id").references((): AnyPgColumn => employee_groups.id, {
      onDelete: "cascade",
    }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("user_access_items_user_idx").on(table.user_id),
    uniqueIndex("user_access_items_branch_idx").on(table.user_id, table.branch_id),
    uniqueIndex("user_access_items_department_idx").on(table.user_id, table.department_id),
    uniqueIndex("user_access_items_group_idx").on(table.user_id, table.employee_group_id),
    check(
      "user_access_items_one_target_chk",
      sql`num_nonnulls(${table.branch_id}, ${table.department_id}, ${table.employee_group_id}) = 1`
    ),
  ]
);

// Custom role (`custom_roles`): a role a company adds on top of the five built-in ones.
// It says only WHAT its holders may do (`permissions`, a per-module CRUD map); WHOSE data
// they see is set per account (users.access_scope).
export const custom_roles = pgTable(
  "custom_roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references((): AnyPgColumn => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 60 }).notNull(),
    description: varchar("description", { length: 200 }),
    permissions: jsonb("permissions")
      .$type<Record<string, Record<string, boolean>>>()
      .default({})
      .notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("custom_roles_org_name_idx").on(table.organization_id, table.name)]
);

export type CustomRole = typeof custom_roles.$inferSelect;
export type NewCustomRole = typeof custom_roles.$inferInsert;
export type UserAccessItem = typeof user_access_items.$inferSelect;

// 12. Session (`sessions`)
export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  organization_id: uuid("organization_id").references(
    (): AnyPgColumn => organizations.id,
    { onDelete: "cascade" }
  ),
  user_id: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  super_admin_id: uuid("super_admin_id").references(
    () => superAdmins.id,
    { onDelete: "cascade" }
  ),
  token_hash: varchar("token_hash", { length: 255 }).notNull().unique(),
  remember_me: boolean("remember_me").default(false).notNull(),
  expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
  ip_address: varchar("ip_address", { length: 45 }),
  user_agent: varchar("user_agent", { length: 255 }),
  revoked_at: timestamp("revoked_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// 13. PasswordResetToken (`password_reset_tokens`)
export const password_reset_tokens = pgTable("password_reset_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  organization_id: uuid("organization_id")
    .notNull()
    .references((): AnyPgColumn => organizations.id, { onDelete: "cascade" }),
  user_id: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  token_hash: varchar("token_hash", { length: 255 }).notNull().unique(),
  expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
  used_at: timestamp("used_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// 14. AuditLog (`audit_logs`)
export const audit_logs = pgTable(
  "audit_logs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    organization_id: uuid("organization_id").references(
      (): AnyPgColumn => organizations.id,
      { onDelete: "set null" }
    ),
    user_id: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    super_admin_id: uuid("super_admin_id").references(
      () => superAdmins.id,
      { onDelete: "set null" }
    ),
    action: varchar("action", { length: 100 }).notNull(),
    entity: varchar("entity", { length: 100 }).notNull(),
    entity_id: varchar("entity_id", { length: 64 }),
    details: jsonb("details"),
    ip_address: varchar("ip_address", { length: 45 }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    // Serves "latest audit events for this company" (users.service getAuditLogs).
    index("audit_logs_org_created_idx").on(table.organization_id, table.created_at),
  ]
);

export type SuperAdmin = typeof superAdmins.$inferSelect;
export type NewSuperAdmin = typeof superAdmins.$inferInsert;
export type PlatformAdmin = SuperAdmin;
export type NewPlatformAdmin = NewSuperAdmin;
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;
export type PasswordResetToken = typeof password_reset_tokens.$inferSelect;
export type NewPasswordResetToken = typeof password_reset_tokens.$inferInsert;
export type AuditLog = typeof audit_logs.$inferSelect;
export type NewAuditLog = typeof audit_logs.$inferInsert;

// 15. RolePermission (`role_permissions`)
export const rolePermissions = pgTable(
  "role_permissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references((): AnyPgColumn => organizations.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull(),
    can_manage_structure: boolean("can_manage_structure").default(false).notNull(),
    can_manage_workforce: boolean("can_manage_workforce").default(false).notNull(),
    can_manage_devices: boolean("can_manage_devices").default(false).notNull(),
    can_manage_shifts: boolean("can_manage_shifts").default(false).notNull(),
    can_approve_requests: boolean("can_approve_requests").default(false).notNull(),
    can_export_reports: boolean("can_export_reports").default(false).notNull(),
    can_view_punches: boolean("can_view_punches").default(false).notNull(),
    // Per-module Create / Read / Update / Delete: {"departments":{"create":true,...}}.
    // Empty means the row still only has the old can_* flags above (converted on read).
    permissions: jsonb("permissions")
      .$type<Record<string, Record<string, boolean>>>()
      .default({})
      .notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("role_permissions_org_role_idx").on(table.organization_id, table.role),
  ]
);

export type RolePermission = typeof rolePermissions.$inferSelect;
export type NewRolePermission = typeof rolePermissions.$inferInsert;


