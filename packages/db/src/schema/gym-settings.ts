import { pgTable, uuid, varchar, text, integer, numeric, boolean, jsonb, timestamp, date, check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizations } from "./organizations";

// BioTrack Gym (phase 2): one settings row per company. Missing row = the defaults below.

export const gym_settings = pgTable(
  "gym_settings",
  {
    organization_id: uuid("organization_id")
      .primaryKey()
      .references(() => organizations.id, { onDelete: "cascade" }),
    // ISO 4217; null = organizations.currency.
    currency: varchar("currency", { length: 3 }),
    // Percent added to sales and subscriptions, e.g. 5.00 (UAE VAT).
    tax_rate: numeric("tax_rate", { precision: 5, scale: 2 }).default("0").notNull(),
    tax_number: varchar("tax_number", { length: 50 }),
    prices_include_tax: boolean("prices_include_tax").default(true).notNull(),
    invoice_prefix: varchar("invoice_prefix", { length: 10 }).default("INV-").notNull(),
    purchase_prefix: varchar("purchase_prefix", { length: 10 }).default("PUR-").notNull(),
    receipt_footer: text("receipt_footer"),
    // Members are warned this many days before a subscription ends.
    expiry_warning_days: integer("expiry_warning_days").default(7).notNull(),
    // Days after the end date a member may still enter.
    grace_days: integer("grace_days").default(0).notNull(),
    allow_stop: boolean("allow_stop").default(true).notNull(),
    // On: a terminal only lets in members with an active, paid-up plan (the others are switched off on it,
    // never deleted, so their fingerprints stay). Off by default so nothing changes on real hardware until an admin turns it on.
    door_access_follows_plan: boolean("door_access_follows_plan").default(false).notNull(),
    // Staff (not the Company Admin) may change or cancel a membership only this many days after it was
    // sold. null = no limit.
    staff_edit_days: integer("staff_edit_days"),
    // On: a new member with no member number gets the next one (prefix + number).
    auto_member_code: boolean("auto_member_code").default(false).notNull(),
    member_code_prefix: varchar("member_code_prefix", { length: 10 }).default("").notNull(),
    // On: a new member with no card number gets the next free one (digits, printed as a QR card).
    auto_card_no: boolean("auto_card_no").default(false).notNull(),
    require_mobile: boolean("require_mobile").default(false).notNull(),
    unique_mobile: boolean("unique_mobile").default(false).notNull(),
    require_reference_no: boolean("require_reference_no").default(false).notNull(),
    unique_reference_no: boolean("unique_reference_no").default(false).notNull(),
    // en or ar.
    default_language: varchar("default_language", { length: 2 }).default("en").notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("gym_settings_tax_rate_chk", sql`${t.tax_rate} >= 0 AND ${t.tax_rate} <= 100`),
    check("gym_settings_days_chk", sql`${t.expiry_warning_days} BETWEEN 0 AND 90 AND ${t.grace_days} BETWEEN 0 AND 30`),
    check("gym_settings_language_chk", sql`${t.default_language} IN ('en', 'ar')`),
  ]
);

/** Message texts; ~FullName~, ~SubscriptionName~, ~EndDate~ and ~Balance~ are filled in when sent. */
export interface WhatsAppTemplates {
  reminder?: string;
  balance?: string;
  renewal?: string;
}

/**
 * WhatsApp messages to members through the company's own gateway: a URL and an API key. The key is
 * sealed like other secrets (SECRETS_KEY, else JWT_SECRET) and never returned. The worker sends the
 * reminders and the daily report. `access_token_sealed` holds the API key; `phone_number_id`,
 * `business_account_id` and `sender_number` are from the first design and no longer used.
 */
export const whatsapp_settings = pgTable(
  "whatsapp_settings",
  {
    organization_id: uuid("organization_id")
      .primaryKey()
      .references(() => organizations.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").default(false).notNull(),
    provider: varchar("provider", { length: 20 }).default("HTTP").notNull(),
    phone_number_id: varchar("phone_number_id", { length: 40 }),
    business_account_id: varchar("business_account_id", { length: 40 }),
    sender_number: varchar("sender_number", { length: 20 }),
    access_token_sealed: text("access_token_sealed"),
    templates: jsonb("templates").$type<WhatsAppTemplates>().default({}).notNull(),
    // Not used any more: replaced by `remind_days` (several days).
    remind_days_before: integer("remind_days_before").default(3).notNull(),
    // Days before the end date a reminder goes out, e.g. {7,3}: one message on each of those days.
    remind_days: integer("remind_days").array().default(sql`'{7,3}'::integer[]`).notNull(),
    // Gateway address (http or https) the worker posts each message to.
    api_url: text("api_url"),
    // Calling code without "+", put in front of numbers written locally.
    country_code: varchar("country_code", { length: 3 }).default("971").notNull(),
    // HH:MM in the company's time zone.
    remind_time: varchar("remind_time", { length: 5 }).default("09:00").notNull(),
    // Which messages go out. The master switch `enabled` still turns everything off.
    send_reminders: boolean("send_reminders").default(true).notNull(),
    send_balance: boolean("send_balance").default(true).notNull(),
    send_renewal: boolean("send_renewal").default(true).notNull(),
    send_daily_report: boolean("send_daily_report").default(true).notNull(),
    // Gets the daily report; empty = no report.
    manager_phone: varchar("manager_phone", { length: 40 }),
    daily_report_time: varchar("daily_report_time", { length: 5 }).default("21:00").notNull(),
    last_reminder_on: date("last_reminder_on"),
    last_report_on: date("last_report_on"),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("whatsapp_settings_provider_v2_chk", sql`${t.provider} IN ('META_CLOUD', 'HTTP')`),
    check("whatsapp_settings_times_chk", sql`${t.remind_time} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND ${t.daily_report_time} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
    check("whatsapp_settings_country_chk", sql`${t.country_code} ~ '^[1-9][0-9]{0,2}$'`),
    check("whatsapp_settings_remind_chk", sql`${t.remind_days_before} BETWEEN 0 AND 30`),
    check("whatsapp_settings_remind_days_chk", sql`cardinality(${t.remind_days}) BETWEEN 1 AND 5`),
  ]
);

export type GymSettings = typeof gym_settings.$inferSelect;
export type WhatsAppSettings = typeof whatsapp_settings.$inferSelect;

/**
 * Every WhatsApp message the worker tried to send. A member gets each REMINDER, BALANCE and RENEWAL
 * once per membership (the unique index), so a restart or a second worker never sends it twice; the
 * DAILY_REPORT has no membership and is guarded by `whatsapp_settings.last_report_on`.
 */
export const whatsapp_messages = pgTable(
  "whatsapp_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 20 }).notNull(),
    member_id: uuid("member_id"),
    subscription_id: uuid("subscription_id"),
    // Which reminder of a membership: the days before the end date for a REMINDER (7, 3 ...), else 0.
    slot: integer("slot").default(0).notNull(),
    to_number: varchar("to_number", { length: 20 }).notNull(),
    // PENDING while being sent (also claims the message, so nobody sends it twice), then SENT or FAILED. A FAILED one may be tried again.
    status: varchar("status", { length: 10 }).notNull(),
    error: text("error"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("whatsapp_messages_once_v2_idx").on(t.subscription_id, t.kind, t.slot).where(sql`${t.subscription_id} IS NOT NULL AND ${t.status} IN ('PENDING', 'SENT')`),
    index("whatsapp_messages_org_created_idx").on(t.organization_id, t.created_at),
    check("whatsapp_messages_kind_chk", sql`${t.kind} IN ('REMINDER', 'BALANCE', 'RENEWAL', 'DAILY_REPORT')`),
    check("whatsapp_messages_status_chk", sql`${t.status} IN ('PENDING', 'SENT', 'FAILED')`),
  ]
);

export type WhatsAppMessage = typeof whatsapp_messages.$inferSelect;
