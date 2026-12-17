import {
  pgTable,
  uuid,
  varchar,
  text,
  date,
  timestamp,
  boolean,
  numeric,
  uniqueIndex,
  type AnyPgColumn,
  primaryKey,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { memberStatusEnum } from "./enums";
import { organizations, branches, departments, designations } from "./organizations";
import { bytea } from "./columns";

// 7. Member (`members`)
export const members = pgTable(
  "members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    member_code: varchar("member_code", { length: 50 }).notNull(),
    device_pin: varchar("device_pin", { length: 20 }).notNull(),
    first_name: varchar("first_name", { length: 100 }).notNull(),
    last_name: varchar("last_name", { length: 100 }),
    email: varchar("email", { length: 200 }),
    phone: varchar("phone", { length: 40 }),
    mobile: varchar("mobile", { length: 40 }),
    gender: varchar("gender", { length: 10 }),
    birth_date: date("birth_date"),
    passport_no: varchar("passport_no", { length: 50 }),
    // The gym's own reference (a paper form number, a referral code). Required or unique per company when the gym settings say so.
    reference_no: varchar("reference_no", { length: 50 }),
    // Digits the terminal reads from a card; written to the terminal when the person is added there.
    card_no: varchar("card_no", { length: 10 }),
    // USER = punch only, ADMIN = may open the terminal menu.
    device_privilege: varchar("device_privilege", { length: 10 }).default("USER").notNull(),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    department_id: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    designation_id: uuid("designation_id").references(() => designations.id, {
      onDelete: "set null",
    }),
    join_date: date("join_date"),
    end_date: date("end_date"),
    status: memberStatusEnum("status").default("ACTIVE").notNull(),
    // Gym fields (BioTrack Gym phase 2).
    national_id: varchar("national_id", { length: 50 }),
    nationality: varchar("nationality", { length: 60 }),
    address: text("address"),
    city: varchar("city", { length: 100 }),
    emergency_contact_name: varchar("emergency_contact_name", { length: 100 }),
    emergency_contact_phone: varchar("emergency_contact_phone", { length: 40 }),
    blood_group: varchar("blood_group", { length: 3 }),
    height_cm: numeric("height_cm", { precision: 5, scale: 1 }),
    weight_kg: numeric("weight_kg", { precision: 5, scale: 1 }),
    medical_notes: text("medical_notes"),
    // The date the national ID or Emirates ID runs out.
    id_expiry_date: date("id_expiry_date"),
    // What they train for (FITNESS_GOALS in shared) and how they first heard of the gym (MEMBER_SOURCES).
    fitness_goal: varchar("fitness_goal", { length: 30 }),
    source: varchar("source", { length: 30 }),
    notes: text("notes"),
    // Who brought them (another member).
    referred_by_member_id: uuid("referred_by_member_id").references((): AnyPgColumn => members.id, {
      onDelete: "set null",
    }),
    whatsapp_opt_in: boolean("whatsapp_opt_in").default(true).notNull(),
    // en or ar: the language of messages sent to them.
    preferred_language: varchar("preferred_language", { length: 2 }).default("en").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("members_org_code_idx").on(table.organization_id, table.member_code),
    uniqueIndex("members_org_pin_idx")
      .on(table.organization_id, table.device_pin)
      .where(sql`${table.status} != 'TERMINATED'`),
    // Letters and digits only: every machine brand accepts that much. Stricter brand rules
    // (ZKTeco: up to 9 characters) are checked in code, per machine (packages/shared/src/pins.ts).
    check("members_pin_format_chk", sql`${table.device_pin} ~ '^[A-Za-z0-9]{1,20}$'`),
    check("members_gender_chk", sql`${table.gender} IS NULL OR ${table.gender} IN ('MALE', 'FEMALE', 'OTHER')`),
    check("members_card_no_chk", sql`${table.card_no} IS NULL OR ${table.card_no} ~ '^[0-9]{1,10}$'`),
    check("members_blood_group_chk", sql`${table.blood_group} IS NULL OR ${table.blood_group} IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')`),
    check("members_language_chk", sql`${table.preferred_language} IN ('en', 'ar')`),
    check("members_body_chk", sql`(${table.height_cm} IS NULL OR ${table.height_cm} BETWEEN 50 AND 260) AND (${table.weight_kg} IS NULL OR ${table.weight_kg} BETWEEN 10 AND 400)`),
    check("members_device_privilege_chk", sql`${table.device_privilege} IN ('USER', 'ADMIN')`),
  ]
);

// 7b. MemberPhoto (`member_photos`): at most one small image per member. Kept out of
// `members` so lists never carry image bytes.
export const member_photos = pgTable("member_photos", {
  member_id: uuid("member_id")
    .primaryKey()
    .references(() => members.id, { onDelete: "cascade" }),
  organization_id: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  content_type: varchar("content_type", { length: 30 }).notNull(),
  data: bytea("data").notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// 8. MemberGroup (`member_groups`)
export const member_groups = pgTable(
  "member_groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 150 }).notNull(),
    description: text("description"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("member_groups_org_name_idx").on(table.organization_id, table.name),
  ]
);

// 9. MemberGroupMember (`member_group_members`)
export const member_group_members = pgTable(
  "member_group_members",
  {
    member_group_id: uuid("member_group_id")
      .notNull()
      .references(() => member_groups.id, { onDelete: "cascade" }),
    member_id: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.member_group_id, table.member_id] }),
  ]
);

export type Member = typeof members.$inferSelect;
export type NewMember = typeof members.$inferInsert;
export type MemberGroup = typeof member_groups.$inferSelect;
export type NewMemberGroup = typeof member_groups.$inferInsert;
export type MemberGroupMember = typeof member_group_members.$inferSelect;
export type NewMemberGroupMember = typeof member_group_members.$inferInsert;

