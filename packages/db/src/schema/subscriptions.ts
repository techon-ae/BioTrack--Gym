import { pgTable, uuid, varchar, integer, numeric, boolean, timestamp, date, index, uniqueIndex, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizations } from "./organizations";
import { superAdmins } from "./auth";

// The platform's price list, managed in the Super Admin console. A limit that is null means no limit.
export const subscription_plans = pgTable(
  "subscription_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // At most 50 characters: it is copied to organizations.plan_code.
    name: varchar("name", { length: 50 }).notNull(),
    price: numeric("price", { precision: 10, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    billing_period: varchar("billing_period", { length: 7 }).notNull(),
    max_branches: integer("max_branches"),
    max_employees: integer("max_employees"),
    max_devices: integer("max_devices"),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("subscription_plans_name_idx").on(table.name),
    check("subscription_plans_values_chk", sql`${table.price} >= 0 AND ${table.billing_period} IN ('MONTHLY', 'YEARLY')`),
  ]
);

// One company's subscription for a period. Price and limits are copied from the plan when it is made, so
// changing a plan later does not rewrite what a company bought. Rows are cancelled, never deleted.
export const company_subscriptions = pgTable(
  "company_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    plan_id: uuid("plan_id")
      .notNull()
      .references(() => subscription_plans.id, { onDelete: "restrict" }),
    plan_name: varchar("plan_name", { length: 50 }).notNull(),
    price: numeric("price", { precision: 10, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    billing_period: varchar("billing_period", { length: 7 }).notNull(),
    max_branches: integer("max_branches"),
    max_employees: integer("max_employees"),
    max_devices: integer("max_devices"),
    starts_on: date("starts_on").notNull(),
    ends_on: date("ends_on").notNull(),
    note: varchar("note", { length: 200 }),
    cancelled_at: timestamp("cancelled_at", { withTimezone: true }),
    // When the warning emails (14 and 3 days before the end) went out.
    warned_early_at: timestamp("warned_early_at", { withTimezone: true }),
    warned_late_at: timestamp("warned_late_at", { withTimezone: true }),
    // When the company was suspended for this period ending; set once, so a reactivation by hand stays.
    expiry_handled_at: timestamp("expiry_handled_at", { withTimezone: true }),
    created_by_super_admin_id: uuid("created_by_super_admin_id").references(() => superAdmins.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("company_subscriptions_org_idx").on(table.organization_id, table.starts_on),
    check("company_subscriptions_dates_chk", sql`${table.ends_on} >= ${table.starts_on} AND ${table.price} >= 0`),
  ]
);

export type SubscriptionPlanRow = typeof subscription_plans.$inferSelect;
export type CompanySubscriptionRow = typeof company_subscriptions.$inferSelect;
