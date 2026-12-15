import { pgTable, uuid, varchar, text, integer, numeric, boolean, jsonb, timestamp, check } from "drizzle-orm/pg-core";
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

/** Message texts per event; `{name}`, `{plan}`, `{end_date}` are filled in when sent. */
export interface WhatsAppTemplates {
  welcome?: string;
  expiryReminder?: string;
  expired?: string;
  paymentReceipt?: string;
}

/**
 * WhatsApp Business (Cloud API) for member messages. The access token is sealed like other
 * secrets (SECRETS_KEY, else JWT_SECRET) and never returned whole.
 */
export const whatsapp_settings = pgTable(
  "whatsapp_settings",
  {
    organization_id: uuid("organization_id")
      .primaryKey()
      .references(() => organizations.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").default(false).notNull(),
    provider: varchar("provider", { length: 20 }).default("META_CLOUD").notNull(),
    phone_number_id: varchar("phone_number_id", { length: 40 }),
    business_account_id: varchar("business_account_id", { length: 40 }),
    sender_number: varchar("sender_number", { length: 20 }),
    access_token_sealed: text("access_token_sealed"),
    templates: jsonb("templates").$type<WhatsAppTemplates>().default({}).notNull(),
    remind_days_before: integer("remind_days_before").default(3).notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("whatsapp_settings_provider_chk", sql`${t.provider} IN ('META_CLOUD')`),
    check("whatsapp_settings_remind_chk", sql`${t.remind_days_before} BETWEEN 0 AND 30`),
  ]
);

export type GymSettings = typeof gym_settings.$inferSelect;
export type WhatsAppSettings = typeof whatsapp_settings.$inferSelect;
