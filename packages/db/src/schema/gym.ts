import {
  pgTable,
  uuid,
  varchar,
  text,
  date,
  integer,
  numeric,
  boolean,
  jsonb,
  timestamp,
  uniqueIndex,
  index,
  primaryKey,
  check,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizations, branches } from "./organizations";
import { members } from "./members";
import { users } from "./auth";
import { areas, devices } from "./devices";
import {
  durationUnitEnum,
  subscriptionStatusEnum,
  subscriptionEventEnum,
  discountTypeEnum,
  discountScopeEnum,
  paymentMethodKindEnum,
  doorAntiPassbackEnum,
} from "./enums-gym";

// BioTrack Gym (phase 2): plans, subscriptions, payments, discounts, doors and access times.
// Every table carries organization_id, so `db:rls` gives it the same tenant policy as the rest.
// Money is numeric(12,2) (Drizzle returns it as a string: never do sums in floating point).

const money = (name: string) => numeric(name, { precision: 12, scale: 2 });
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();
const org = () =>
  uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" });

// ── Access time zones and doors ───────────────────────────────────────

/** One open window of an access time zone: weekday 0 (Sunday) to 6, local "HH:MM" times. */
export interface AccessWindow {
  day: number;
  from: string;
  to: string;
}

/**
 * When a door lets people in (ZKTeco "time zone"). `device_tz_no` is the slot the terminal
 * stores it in (1 to 50; 1 is the terminal's own "always" zone, so ours start at 2).
 */
export const access_timezones = pgTable(
  "access_timezones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    name: varchar("name", { length: 100 }).notNull(),
    device_tz_no: integer("device_tz_no").notNull(),
    windows: jsonb("windows").$type<AccessWindow[]>().default([]).notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    uniqueIndex("access_timezones_org_name_idx").on(t.organization_id, t.name),
    uniqueIndex("access_timezones_org_slot_idx").on(t.organization_id, t.device_tz_no),
    check("access_timezones_slot_chk", sql`${t.device_tz_no} BETWEEN 2 AND 50`),
  ]
);

/** A door (or turnstile) at a gym location, opened by a terminal. */
export const doors = pgTable(
  "doors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    device_id: uuid("device_id").references(() => devices.id, { onDelete: "set null" }),
    // Zone of the gym this door belongs to (optional).
    area_id: uuid("area_id").references(() => areas.id, { onDelete: "set null" }),
    // IN: an entry door, OUT: an exit door, NONE: passback is not checked.
    anti_passback: doorAntiPassbackEnum("anti_passback").default("NONE").notNull(),
    name: varchar("name", { length: 100 }).notNull(),
    // Door number on the controller (1 for a single-door terminal).
    door_no: integer("door_no").default(1).notNull(),
    // Null: the door follows each member's plan only.
    access_timezone_id: uuid("access_timezone_id").references(() => access_timezones.id, { onDelete: "set null" }),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    uniqueIndex("doors_org_branch_name_idx").on(t.organization_id, t.branch_id, t.name),
    check("doors_door_no_chk", sql`${t.door_no} BETWEEN 1 AND 8`),
  ]
);

// ── Plans ─────────────────────────────────────────────────────────────

export const subscription_categories = pgTable(
  "subscription_categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [uniqueIndex("subscription_categories_org_name_idx").on(t.organization_id, t.name)]
);

/** What a member can buy: length, price, visits and which doors and hours it opens. */
export const subscription_plans = pgTable(
  "subscription_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    category_id: uuid("category_id").references(() => subscription_categories.id, { onDelete: "set null" }),
    // Null: sold at every branch.
    branch_id: uuid("branch_id").references(() => branches.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    duration_value: integer("duration_value").notNull(),
    duration_unit: durationUnitEnum("duration_unit").notNull(),
    price: money("price").notNull(),
    // Null: unlimited visits.
    visit_limit: integer("visit_limit"),
    // Days a subscription of this plan may be stopped (frozen) in total.
    max_stop_days: integer("max_stop_days").default(0).notNull(),
    // Weekdays (0 = Sunday) the plan lets people in; null = every day.
    permitted_days: jsonb("permitted_days").$type<number[]>(),
    access_timezone_id: uuid("access_timezone_id").references(() => access_timezones.id, { onDelete: "set null" }),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    uniqueIndex("subscription_plans_org_name_idx").on(t.organization_id, t.name),
    check("subscription_plans_duration_chk", sql`${t.duration_value} > 0`),
    check("subscription_plans_price_chk", sql`${t.price} >= 0`),
    check("subscription_plans_visit_limit_chk", sql`${t.visit_limit} IS NULL OR ${t.visit_limit} > 0`),
    check("subscription_plans_stop_days_chk", sql`${t.max_stop_days} >= 0`),
  ]
);

/** Doors a plan opens. A plan with no rows opens every door of its branches. */
export const subscription_plan_doors = pgTable(
  "subscription_plan_doors",
  {
    plan_id: uuid("plan_id")
      .notNull()
      .references(() => subscription_plans.id, { onDelete: "cascade" }),
    door_id: uuid("door_id")
      .notNull()
      .references(() => doors.id, { onDelete: "cascade" }),
    organization_id: org(),
  },
  (t) => [primaryKey({ columns: [t.plan_id, t.door_id] })]
);

// ── Discounts ─────────────────────────────────────────────────────────

export const discounts = pgTable(
  "discounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    name: varchar("name", { length: 100 }).notNull(),
    // Optional code typed at the counter.
    code: varchar("code", { length: 40 }),
    type: discountTypeEnum("type").notNull(),
    value: money("value").notNull(),
    applies_to: discountScopeEnum("applies_to").default("ALL").notNull(),
    valid_from: date("valid_from"),
    valid_until: date("valid_until"),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    uniqueIndex("discounts_org_name_idx").on(t.organization_id, t.name),
    uniqueIndex("discounts_org_code_idx").on(t.organization_id, t.code).where(sql`${t.code} IS NOT NULL`),
    check("discounts_value_chk", sql`${t.value} > 0 AND (${t.type} <> 'PERCENT' OR ${t.value} <= 100)`),
    check("discounts_dates_chk", sql`${t.valid_from} IS NULL OR ${t.valid_until} IS NULL OR ${t.valid_until} >= ${t.valid_from}`),
  ]
);

// ── Member subscriptions ──────────────────────────────────────────────

/**
 * One plan bought by one member. Name, price and length are copied from the plan, so changing
 * a plan never changes what was sold. `end_date` moves when the subscription is stopped and
 * activated again (the stopped days are added); every change is a line in the history below.
 */
export const member_subscriptions = pgTable(
  "member_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    member_id: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "restrict" }),
    plan_id: uuid("plan_id")
      .notNull()
      .references(() => subscription_plans.id, { onDelete: "restrict" }),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    plan_name: varchar("plan_name", { length: 120 }).notNull(),
    // Printed on the invoice, e.g. MS-000012 (per company).
    invoice_number: varchar("invoice_number", { length: 40 }).notNull(),
    // The trainer looking after the member, if any (a plain list, not a login).
    trainer_id: uuid("trainer_id").references(() => trainers.id, { onDelete: "set null" }),
    // Weekdays (0 = Sunday) the member may come; null = every day. Copied from the plan.
    permitted_days: jsonb("permitted_days").$type<number[]>(),
    start_date: date("start_date").notNull(),
    end_date: date("end_date").notNull(),
    status: subscriptionStatusEnum("status").default("ACTIVE").notNull(),
    visit_limit: integer("visit_limit"),
    visits_used: integer("visits_used").default(0).notNull(),
    price: money("price").notNull(),
    discount_id: uuid("discount_id").references(() => discounts.id, { onDelete: "set null" }),
    discount_amount: money("discount_amount").default("0").notNull(),
    total_amount: money("total_amount").notNull(),
    // Set while STOPPED: the day it was stopped.
    stopped_on: date("stopped_on"),
    stop_days_used: integer("stop_days_used").default(0).notNull(),
    max_stop_days: integer("max_stop_days").default(0).notNull(),
    // The subscription this one renews (the history of a member's renewals).
    renewed_from_id: uuid("renewed_from_id").references((): AnyPgColumn => member_subscriptions.id, {
      onDelete: "set null",
    }),
    // The day the member promised to pay what is still owed; cleared when nothing is owed.
    next_due_date: date("next_due_date"),
    notes: text("notes"),
    created_by_user_id: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    index("member_subscriptions_org_member_idx").on(t.organization_id, t.member_id),
    uniqueIndex("member_subscriptions_org_invoice_idx").on(t.organization_id, t.invoice_number),
    index("member_subscriptions_org_end_idx").on(t.organization_id, t.status, t.end_date),
    check("member_subscriptions_dates_chk", sql`${t.end_date} >= ${t.start_date}`),
    check(
      "member_subscriptions_amounts_chk",
      sql`${t.price} >= 0 AND ${t.discount_amount} >= 0 AND ${t.total_amount} >= 0 AND ${t.discount_amount} <= ${t.price}`
    ),
    check("member_subscriptions_visits_chk", sql`${t.visits_used} >= 0 AND (${t.visit_limit} IS NULL OR ${t.visit_limit} > 0)`),
    check("member_subscriptions_stop_chk", sql`${t.stop_days_used} >= 0 AND ${t.max_stop_days} >= 0`),
    check(
      "member_subscriptions_stopped_chk",
      sql`(${t.status} = 'STOPPED') = (${t.stopped_on} IS NOT NULL)`
    ),
  ]
);

/** History of a subscription: created, stopped, activated, renewed, cancelled. Never edited. */
export const member_subscription_events = pgTable(
  "member_subscription_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    subscription_id: uuid("subscription_id")
      .notNull()
      .references(() => member_subscriptions.id, { onDelete: "cascade" }),
    event: subscriptionEventEnum("event").notNull(),
    event_date: date("event_date").notNull(),
    // The end date before and after the event (a stop or activation moves it).
    old_end_date: date("old_end_date"),
    new_end_date: date("new_end_date"),
    reason: varchar("reason", { length: 300 }),
    user_id: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: createdAt(),
  },
  (t) => [index("member_subscription_events_sub_idx").on(t.subscription_id, t.created_at)]
);

// ── Payments ──────────────────────────────────────────────────────────

/** Coaches the gym names on memberships. Not logins: a trainer needs no account. */
export const trainers = pgTable(
  "trainers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    branch_id: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    name: varchar("name", { length: 120 }).notNull(),
    mobile: varchar("mobile", { length: 40 }),
    email: varchar("email", { length: 255 }),
    notes: text("notes"),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [uniqueIndex("trainers_org_name_idx").on(t.organization_id, t.name)]
);

export const payment_methods = pgTable(
  "payment_methods",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    name: varchar("name", { length: 60 }).notNull(),
    kind: paymentMethodKindEnum("kind").notNull(),
    sort_order: integer("sort_order").default(0).notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [uniqueIndex("payment_methods_org_name_idx").on(t.organization_id, t.name)]
);

export type AccessTimezone = typeof access_timezones.$inferSelect;
export type Door = typeof doors.$inferSelect;
export type SubscriptionCategory = typeof subscription_categories.$inferSelect;
export type SubscriptionPlan = typeof subscription_plans.$inferSelect;
export type Discount = typeof discounts.$inferSelect;
export type MemberSubscription = typeof member_subscriptions.$inferSelect;
export type MemberSubscriptionEvent = typeof member_subscription_events.$inferSelect;
export type PaymentMethod = typeof payment_methods.$inferSelect;
export type Trainer = typeof trainers.$inferSelect;
