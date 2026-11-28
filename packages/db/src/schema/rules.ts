import {
  pgTable,
  uuid,
  varchar,
  jsonb,
  integer,
  smallint,
  boolean,
  timestamp,
  date,
  text,
  uniqueIndex,
  index,
  primaryKey,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  ruleScopeEnum,
  overtimeModeEnum,
  missingCheckoutResultEnum,
  punchPairingEnum,
  alertFrequencyEnum,
  alertTypeEnum,
  alertStatusEnum,
  webPunchModeEnum,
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
    // Weekdays 0 (Sunday) to 6 (Saturday). An empty list means the rule set has no weekend.
    weekend_days: integer("weekend_days")
      .array()
      .default(sql`'{0,6}'::integer[]`)
      .notNull(),
    weekend_color: varchar("weekend_color", { length: 20 }),
    overtime_mode: overtimeModeEnum("overtime_mode").default("DISABLED").notNull(),
    compensate_enabled: boolean("compensate_enabled").default(false).notNull(),
    // Normal working days: overtime counts only from the minimum and never beyond the maximum (null = no limit).
    // Existing rule sets keep counting normal-day overtime (true); new Global rule sets start with it off.
    workday_ot_enabled: boolean("workday_ot_enabled").default(true).notNull(),
    workday_ot_min_minutes: integer("workday_ot_min_minutes"),
    workday_ot_max_minutes: integer("workday_ot_max_minutes"),
    weekend_ot_enabled: boolean("weekend_ot_enabled").default(false).notNull(),
    weekend_ot_min_minutes: integer("weekend_ot_min_minutes"),
    weekend_ot_max_minutes: integer("weekend_ot_max_minutes"),
    holiday_ot_enabled: boolean("holiday_ot_enabled").default(false).notNull(),
    holiday_ot_min_minutes: integer("holiday_ot_min_minutes"),
    holiday_ot_max_minutes: integer("holiday_ot_max_minutes"),
    weekly_ot_enabled: boolean("weekly_ot_enabled").default(false).notNull(),
    weekly_ot_min_minutes: integer("weekly_ot_min_minutes"),
    weekly_ot_max_minutes: integer("weekly_ot_max_minutes"),
    // Overtime rounding (minutes, null = none) and up to three levels with pay rates per kind (OtLevels in shared).
    ot_round_unit: integer("ot_round_unit"),
    ot_round_mode: varchar("ot_round_mode", { length: 10 }).default("DOWN").notNull(),
    ot_levels: jsonb("ot_levels").$type<Record<string, { level1UpTo: number | null; level2UpTo: number | null; rates: number[] }>>().default({}).notNull(),
    late_half_day_from_min: integer("late_half_day_from_min"),
    late_full_day_from_min: integer("late_full_day_from_min"),
    early_half_day_from_min: integer("early_half_day_from_min"),
    early_full_day_from_min: integer("early_full_day_from_min"),
    // Minutes of lateness (or early leaving) that are forgiven: inside the grace they count as 0.
    late_grace_minutes: integer("late_grace_minutes").default(0).notNull(),
    early_grace_minutes: integer("early_grace_minutes").default(0).notNull(),
    missing_checkout_result: missingCheckoutResultEnum("missing_checkout_result")
      .default("INCOMPLETE")
      .notNull(),
    // How worked time is read from punches.
    punch_pairing: punchPairingEnum("punch_pairing").default("FIRST_LAST").notNull(),
    alert_late_limit: integer("alert_late_limit"),
    alert_early_leave_limit: integer("alert_early_leave_limit"),
    alert_absence_limit: integer("alert_absence_limit"),
    alert_frequency: alertFrequencyEnum("alert_frequency").default("NONE").notNull(),
    alert_weekday: smallint("alert_weekday"),
    alert_month_day: smallint("alert_month_day"),
    // Punching from the app: OFF, inside the branch area, or anywhere (location recorded).
    web_punch: webPunchModeEnum("web_punch").default("OFF").notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("rule_sets_org_name_idx").on(table.organization_id, table.name),
    // Exactly one GLOBAL rule set per company, and at most one rule set per group.
    uniqueIndex("rule_sets_one_global_idx")
      .on(table.organization_id)
      .where(sql`${table.scope} = 'GLOBAL'`),
    uniqueIndex("rule_sets_one_per_group_idx")
      .on(table.employee_group_id)
      .where(sql`${table.scope} = 'GROUP'`),
    check(
      "rule_sets_group_target_chk",
      sql`(${table.scope} = 'GROUP') = (${table.employee_group_id} IS NOT NULL)`
    ),
    check(
      "rule_sets_weekend_days_chk",
      sql`${table.weekend_days} <@ ARRAY[0,1,2,3,4,5,6]`
    ),
    // Late and early rules: each number is optional (empty = that step never applies);
    // when both are set, half day starts before full day.
    check(
      "rule_sets_late_chk",
      sql`COALESCE(${table.late_half_day_from_min}, 0) >= 0 AND COALESCE(${table.late_full_day_from_min}, 0) >= 0 AND
        (${table.late_half_day_from_min} IS NULL OR ${table.late_full_day_from_min} IS NULL OR
         ${table.late_half_day_from_min} < ${table.late_full_day_from_min})`
    ),
    check(
      "rule_sets_early_chk",
      sql`COALESCE(${table.early_half_day_from_min}, 0) >= 0 AND COALESCE(${table.early_full_day_from_min}, 0) >= 0 AND
        (${table.early_half_day_from_min} IS NULL OR ${table.early_full_day_from_min} IS NULL OR
         ${table.early_half_day_from_min} < ${table.early_full_day_from_min})`
    ),
    check(
      "rule_sets_grace_chk",
      sql`${table.late_grace_minutes} >= 0 AND ${table.early_grace_minutes} >= 0`
    ),
    // Overtime ranges: minutes are not negative and the minimum is not above the maximum.
    check(
      "rule_sets_workday_ot_chk",
      sql`COALESCE(${table.workday_ot_min_minutes}, 0) >= 0 AND COALESCE(${table.workday_ot_max_minutes}, 0) >= 0 AND
        (${table.workday_ot_min_minutes} IS NULL OR ${table.workday_ot_max_minutes} IS NULL OR
         ${table.workday_ot_min_minutes} <= ${table.workday_ot_max_minutes})`
    ),
    check(
      "rule_sets_weekend_ot_chk",
      sql`COALESCE(${table.weekend_ot_min_minutes}, 0) >= 0 AND COALESCE(${table.weekend_ot_max_minutes}, 0) >= 0 AND
        (${table.weekend_ot_min_minutes} IS NULL OR ${table.weekend_ot_max_minutes} IS NULL OR
         ${table.weekend_ot_min_minutes} <= ${table.weekend_ot_max_minutes})`
    ),
    check(
      "rule_sets_holiday_ot_chk",
      sql`COALESCE(${table.holiday_ot_min_minutes}, 0) >= 0 AND COALESCE(${table.holiday_ot_max_minutes}, 0) >= 0 AND
        (${table.holiday_ot_min_minutes} IS NULL OR ${table.holiday_ot_max_minutes} IS NULL OR
         ${table.holiday_ot_min_minutes} <= ${table.holiday_ot_max_minutes})`
    ),
    check(
      "rule_sets_weekly_ot_chk",
      sql`COALESCE(${table.weekly_ot_min_minutes}, 0) >= 0 AND COALESCE(${table.weekly_ot_max_minutes}, 0) >= 0 AND
        (${table.weekly_ot_min_minutes} IS NULL OR ${table.weekly_ot_max_minutes} IS NULL OR
         ${table.weekly_ot_min_minutes} <= ${table.weekly_ot_max_minutes})`
    ),
    // Alerts: limits are not negative; weekly needs a weekday, monthly needs a day of the month.
    check(
      "rule_sets_alert_chk",
      sql`COALESCE(${table.alert_late_limit}, 0) >= 0 AND COALESCE(${table.alert_early_leave_limit}, 0) >= 0 AND
        COALESCE(${table.alert_absence_limit}, 0) >= 0 AND
        (${table.alert_weekday} IS NULL OR ${table.alert_weekday} BETWEEN 0 AND 6) AND
        (${table.alert_month_day} IS NULL OR ${table.alert_month_day} BETWEEN 1 AND 31) AND
        (${table.alert_frequency} <> 'WEEKLY' OR ${table.alert_weekday} IS NOT NULL) AND
        (${table.alert_frequency} <> 'MONTHLY' OR ${table.alert_month_day} IS NOT NULL)`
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
    check("rule_set_departments_scope_chk", sql`${table.scope} = 'DEPARTMENT'`),
  ]
);

// 26b. RuleSetEmployee (`rule_set_employees`): personal rules. A person is in at most one
// personal rule set, and it beats their group, department and Global rule sets.
export const rule_set_employees = pgTable(
  "rule_set_employees",
  {
    rule_set_id: uuid("rule_set_id")
      .notNull()
      .references(() => rule_sets.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    scope: ruleScopeEnum("scope").default("EMPLOYEE").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.rule_set_id, table.employee_id] }),
    uniqueIndex("rule_set_employees_employee_idx").on(table.employee_id),
    index("rule_set_employees_org_idx").on(table.organization_id),
    check("rule_set_employees_scope_chk", sql`${table.scope} = 'EMPLOYEE'`),
  ]
);

// 27. Holiday (`holidays`): days off, with their own list of who gets them (not part of a rule set).
export const holidays = pgTable(
  "holidays",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    // ALL, or only the departments, groups or people listed in holiday_targets.
    applies_to: varchar("applies_to", { length: 12 }).default("ALL").notNull(),
    name: varchar("name", { length: 150 }).notNull(),
    start_date: date("start_date").notNull(),
    end_date: date("end_date").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("holidays_org_start_idx").on(table.organization_id, table.start_date),
    check("holidays_dates_chk", sql`${table.end_date} >= ${table.start_date}`),
    check("holidays_applies_to_chk", sql`${table.applies_to} IN ('ALL', 'DEPARTMENTS', 'GROUPS', 'EMPLOYEES')`),
  ]
);

// 27b. HolidayTarget (`holiday_targets`): one department, group or person a holiday applies to.
export const holiday_targets = pgTable(
  "holiday_targets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    holiday_id: uuid("holiday_id")
      .notNull()
      .references(() => holidays.id, { onDelete: "cascade" }),
    department_id: uuid("department_id").references(() => departments.id, { onDelete: "cascade" }),
    employee_group_id: uuid("employee_group_id").references(() => employee_groups.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id").references(() => employees.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("holiday_targets_department_idx").on(table.holiday_id, table.department_id),
    uniqueIndex("holiday_targets_group_idx").on(table.holiday_id, table.employee_group_id),
    uniqueIndex("holiday_targets_employee_idx").on(table.holiday_id, table.employee_id),
    index("holiday_targets_org_idx").on(table.organization_id),
    check(
      "holiday_targets_one_chk",
      sql`num_nonnulls(${table.department_id}, ${table.employee_group_id}, ${table.employee_id}) = 1`
    ),
  ]
);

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

