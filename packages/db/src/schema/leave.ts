import { pgTable, uuid, varchar, numeric, smallint, text, boolean, timestamp, uniqueIndex, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizations } from "./organizations";
import { employees } from "./employees";
import { users } from "./auth";

// Settings per leave type (LEAVE_TYPES in @biometric/shared). The allowance is given in full on
// 1 January; no row, or null days: that type has no allowance and is not limited.
export const leave_policies = pgTable(
  "leave_policies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    leave_type: varchar("leave_type", { length: 20 }).notNull(),
    days_per_year: numeric("days_per_year", { precision: 5, scale: 1 }),
    // Whether days of this type are paid. Null: the default (`isPaidLeave` in shared).
    is_paid: boolean("is_paid"),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("leave_policies_org_type_idx").on(table.organization_id, table.leave_type),
    check("leave_policies_days_chk", sql`${table.days_per_year} IS NULL OR (${table.days_per_year} >= 0 AND ${table.days_per_year} <= 366)`),
  ]
);

// Days HR adds (or takes away, negative) for one person, leave type and year, e.g. days carried over.
// Never edited: a correction is another adjustment.
export const leave_adjustments = pgTable(
  "leave_adjustments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    leave_type: varchar("leave_type", { length: 20 }).notNull(),
    year: smallint("year").notNull(),
    days: numeric("days", { precision: 5, scale: 1 }).notNull(),
    reason: text("reason").notNull(),
    created_by_user_id: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("leave_adjustments_org_year_idx").on(table.organization_id, table.year, table.employee_id),
    check("leave_adjustments_days_chk", sql`${table.days} <> 0 AND abs(${table.days}) <= 366`),
  ]
);

// Leave types a company adds beside the built-in ones. Requests store the name, so a type is
// switched off rather than renamed or deleted.
export const leave_types = pgTable(
  "leave_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 20 }).notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  // A plain index: drizzle-kit push cannot read one on lower(name). Names differing only in case are
  // refused by the service (leaveTypeNameProblem), which compares case-insensitively.
  (table) => [uniqueIndex("leave_types_org_name_idx").on(table.organization_id, table.name)]
);

export type LeavePolicyRow = typeof leave_policies.$inferSelect;
export type LeaveAdjustment = typeof leave_adjustments.$inferSelect;
