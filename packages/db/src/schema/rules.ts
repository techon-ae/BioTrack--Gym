import {
  pgTable,
  uuid,
  varchar,
  integer,
  smallint,
  boolean,
  timestamp,
  date,
  text,
  uniqueIndex,
  primaryKey,
  check,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  ruleScopeEnum,
  overtimeModeEnum,
  missingCheckoutResultEnum,
  alertFrequencyEnum,
  alertTypeEnum,
  alertStatusEnum,
} from "./enums";
import { organizations, departments } from "./organizations";
import { employees, employee_groups } from "./employees";

// 25. RuleSet (`rule_sets`)
export const rule_sets = pgTable(
  "rule_sets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    scope: ruleScopeEnum("scope").notNull(),
    name: varchar("name", { length: 150 }).notNull(),
    employee_group_id: uuid("employee_group_id").references(
      () => employee_groups.id,
      { onDelete: "cascade" }
    ),
    weekend_days: integer("weekend_days").array().default(sql`'{}'::integer[]`),
    weekend_color: varchar("weekend_color", { length: 20 }),
    overtime_mode: overtimeModeEnum("overtime_mode").default("DISABLED").notNull(),
    compensate_enabled: boolean("compensate_enabled").default(false).notNull(),
    weekend_ot_enabled: boolean("weekend_ot_enabled").default(false).notNull(),
    weekend_ot_min_minutes: integer("weekend_ot_min_minutes"),
    weekend_ot_max_minutes: integer("weekend_ot_max_minutes"),
    holiday_ot_enabled: boolean("holiday_ot_enabled").default(false).notNull(),
    holiday_ot_min_minutes: integer("holiday_ot_min_minutes"),
    holiday_ot_max_minutes: integer("holiday_ot_max_minutes"),
    weekly_ot_enabled: boolean("weekly_ot_enabled").default(false).notNull(),
    weekly_ot_min_minutes: integer("weekly_ot_min_minutes"),
    weekly_ot_max_minutes: integer("weekly_ot_max_minutes"),
    late_half_day_from_min: integer("late_half_day_from_min"),
    late_full_day_from_min: integer("late_full_day_from_min"),
    early_half_day_from_min: integer("early_half_day_from_min"),
    early_full_day_from_min: integer("early_full_day_from_min"),
    missing_checkout_result: missingCheckoutResultEnum("missing_checkout_result")
      .default("INCOMPLETE")
      .notNull(),
    alert_late_limit: integer("alert_late_limit"),
    alert_early_leave_limit: integer("alert_early_leave_limit"),
    alert_absence_limit: integer("alert_absence_limit"),
    alert_frequency: alertFrequencyEnum("alert_frequency").default("NONE").notNull(),
    alert_weekday: smallint("alert_weekday"),
    alert_month_day: smallint("alert_month_day"),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("rule_sets_org_name_idx").on(table.organization_id, table.name),
    check(
      "rule_sets_alert_schedule_chk",
      sql`(${table.alert_weekday} IS NULL OR ${table.alert_weekday} BETWEEN 0 AND 6)
        AND (${table.alert_month_day} IS NULL OR ${table.alert_month_day} BETWEEN 1 AND 31)
        AND (${table.alert_frequency} <> 'WEEKLY' OR ${table.alert_weekday} IS NOT NULL)
        AND (${table.alert_frequency} <> 'MONTHLY' OR ${table.alert_month_day} IS NOT NULL)`
    ),
  ]
);

// 26. RuleSetDepartment (`rule_set_departments`)
export const rule_set_departments = pgTable(
  "rule_set_departments",
  {
    rule_set_id: uuid("rule_set_id")
      .notNull()
      .references(() => rule_sets.id, { onDelete: "cascade" }),
    department_id: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "cascade" }),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    scope: ruleScopeEnum("scope").default("DEPARTMENT").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.rule_set_id, table.department_id] }),
    uniqueIndex("rule_set_departments_dept_idx").on(table.department_id),
  ]
);

// 27. Holiday (`holidays`)
export const holidays = pgTable("holidays", {
  id: uuid("id").primaryKey().defaultRandom(),
  organization_id: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  rule_set_id: uuid("rule_set_id")
    .notNull()
    .references(() => rule_sets.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 150 }).notNull(),
  start_date: date("start_date").notNull(),
  end_date: date("end_date").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// 28. AlertLog (`alert_logs`)
export const alert_logs = pgTable(
  "alert_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    rule_set_id: uuid("rule_set_id")
      .notNull()
      .references(() => rule_sets.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    alert_type: alertTypeEnum("alert_type").notNull(),
    period_start: date("period_start").notNull(),
    period_end: date("period_end").notNull(),
    count_found: integer("count_found").notNull(),
    limit_value: integer("limit_value").notNull(),
    recipient_emails: text("recipient_emails")
      .array()
      .default(sql`'{}'::text[]`),
    status: alertStatusEnum("status").default("PENDING").notNull(),
    sent_at: timestamp("sent_at", { withTimezone: true }),
    error: text("error"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("alert_logs_dedup_idx").on(
      table.rule_set_id,
      table.employee_id,
      table.alert_type,
      table.period_start,
      table.period_end
    ),
    index("alert_logs_org_created_idx").on(table.organization_id, table.created_at),
    check("alert_logs_period_chk", sql`${table.period_end} >= ${table.period_start}`),
    check("alert_logs_count_chk", sql`${table.count_found} > ${table.limit_value}`),
    check(
      "alert_logs_sent_at_chk",
      sql`${table.status} <> 'SENT' OR ${table.sent_at} IS NOT NULL`
    ),
  ]
);

export type RuleSet = typeof rule_sets.$inferSelect;
export type NewRuleSet = typeof rule_sets.$inferInsert;
export type RuleSetDepartment = typeof rule_set_departments.$inferSelect;
export type NewRuleSetDepartment = typeof rule_set_departments.$inferInsert;
export type Holiday = typeof holidays.$inferSelect;
export type NewHoliday = typeof holidays.$inferInsert;
export type AlertLog = typeof alert_logs.$inferSelect;
export type NewAlertLog = typeof alert_logs.$inferInsert;

