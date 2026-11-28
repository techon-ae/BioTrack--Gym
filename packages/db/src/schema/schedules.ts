import {
  integer,
  pgTable,
  uuid,
  varchar,
  boolean,
  jsonb,
  index,
  timestamp,
  time,
  date,
  smallint,
  uniqueIndex,
  primaryKey,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { periodTypeEnum, assignTargetEnum } from "./enums";
import { organizations, departments } from "./organizations";
import { employees, employee_groups } from "./employees";
import { users } from "./auth";

type UnscheduledSideJson = { enabled: boolean; minMinutes: number; countMinimum: boolean };
type UnscheduledTimeJson = { earlyIn: UnscheduledSideJson; lateOut: UnscheduledSideJson };

// 19. BreakTime (`break_times`)
export const break_times = pgTable(
  "break_times",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 100 }).notNull(),
    start_time: time("start_time", { precision: 0 }).notNull(),
    end_time: time("end_time", { precision: 0 }).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("break_times_org_name_idx").on(table.organization_id, table.name),
  ]
);

// 20. TimeTable (`time_tables`)
export const time_tables = pgTable(
  "time_tables",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 100 }).notNull(),
    start_time: time("start_time", { precision: 0 }).notNull(),
    end_time: time("end_time", { precision: 0 }).notNull(),
    crosses_midnight: boolean("crosses_midnight").default(false).notNull(),
    // Punch windows (all optional). A check-in counts from checkin_start to checkin_end, a check-out
    // from checkout_start to checkout_end; any other punch around the shift is ignored.
    checkin_start: time("checkin_start", { precision: 0 }),
    checkin_end: time("checkin_end", { precision: 0 }),
    checkout_start: time("checkout_start", { precision: 0 }),
    checkout_end: time("checkout_end", { precision: 0 }),
    // Leaving at or after this is not early; before it the full early time counts. Empty = the rule set's early grace.
    leave_from: time("leave_from", { precision: 0 }),
    // Minutes worked for a full day and for a half day. Empty = the working time, and half of it.
    full_day_minutes: integer("full_day_minutes"),
    half_day_minutes: integer("half_day_minutes"),
    // Flexible hours: work full_day_minutes any time between start_time (earliest) and end_time (latest); nobody is late or leaves early.
    is_flexible: boolean("is_flexible").default(false).notNull(),
    clock_in_required: boolean("clock_in_required").default(true).notNull(),
    // False: hours worked never make a day half or absent; checked in and out is a full day.
    day_hours_required: boolean("day_hours_required").default(true).notNull(),
    clock_out_required: boolean("clock_out_required").default(true).notNull(),
    // Overtime for time worked before the shift starts / after it ends. Null = the rules decide.
    unscheduled_time: jsonb("unscheduled_time").$type<UnscheduledTimeJson>(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("time_tables_org_name_idx").on(table.organization_id, table.name),
  ]
);

// 21. TimeTableBreak (`time_table_breaks`)
export const time_table_breaks = pgTable(
  "time_table_breaks",
  {
    time_table_id: uuid("time_table_id")
      .notNull()
      .references(() => time_tables.id, { onDelete: "cascade" }),
    break_time_id: uuid("break_time_id")
      .notNull()
      .references(() => break_times.id, { onDelete: "cascade" }),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.time_table_id, table.break_time_id] }),
  ]
);

// 22. Shift (`shifts`)
export const shifts = pgTable(
  "shifts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 150 }).notNull(),
    time_table_id: uuid("time_table_id")
      .notNull()
      .references(() => time_tables.id, { onDelete: "restrict" }),
    period_type: periodTypeEnum("period_type").notNull(),
    // CYCLE shifts: DAY, WEEK or MONTH, how many of that unit one round lasts, and the day round one began.
    cycle_unit: varchar("cycle_unit", { length: 5 }),
    cycle_length: smallint("cycle_length"),
    cycle_start: date("cycle_start"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("shifts_org_name_idx").on(table.organization_id, table.name),
  ]
);

// 23. ShiftPeriodItem (`shift_period_items`)
export const shift_period_items = pgTable("shift_period_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  organization_id: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  shift_id: uuid("shift_id")
    .notNull()
    .references(() => shifts.id, { onDelete: "cascade" }),
  period_type: periodTypeEnum("period_type").notNull(),
  week_no: smallint("week_no"),
  weekday: smallint("weekday"),
  // CYCLE shifts: the place in the round (1 = first day). Its time_table_id is what that slot works.
  slot: smallint("slot"),
  // Hours for just this weekday (daily shifts). Empty = the shift's own timetable.
  time_table_id: uuid("time_table_id").references(() => time_tables.id, { onDelete: "restrict" }),
});

// 24. ScheduleAssignment (`schedule_assignments`)
export const schedule_assignments = pgTable(
  "schedule_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    shift_id: uuid("shift_id")
      .notNull()
      .references(() => shifts.id, { onDelete: "cascade" }),
    target_type: assignTargetEnum("target_type").notNull(),
    department_id: uuid("department_id").references(() => departments.id, {
      onDelete: "cascade",
    }),
    employee_group_id: uuid("employee_group_id").references(
      () => employee_groups.id,
      { onDelete: "cascade" }
    ),
    employee_id: uuid("employee_id").references(() => employees.id, {
      onDelete: "cascade",
    }),
    start_date: date("start_date").notNull(),
    end_date: date("end_date"),
    /** A temporary shift wins over the usual one on its dates; it always has an end date. */
    is_temporary: boolean("is_temporary").default(false).notNull(),
    created_by_user_id: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    // Exactly one target column is filled and it matches target_type.
    check(
      "schedule_assignments_one_target_chk",
      sql`(
        (${table.target_type} = 'DEPARTMENT' AND ${table.department_id} IS NOT NULL AND ${table.employee_group_id} IS NULL AND ${table.employee_id} IS NULL) OR
        (${table.target_type} = 'GROUP' AND ${table.employee_group_id} IS NOT NULL AND ${table.department_id} IS NULL AND ${table.employee_id} IS NULL) OR
        (${table.target_type} = 'EMPLOYEE' AND ${table.employee_id} IS NOT NULL AND ${table.department_id} IS NULL AND ${table.employee_group_id} IS NULL)
      )`
    ),
    check(
      "schedule_assignments_temporary_chk",
      sql`NOT ${table.is_temporary} OR ${table.end_date} IS NOT NULL`
    ),
    check(
      "schedule_assignments_dates_chk",
      sql`${table.end_date} IS NULL OR ${table.end_date} >= ${table.start_date}`
    ),
    // The same shift cannot be assigned to the same target twice with the same start day
    // (a safety net for double submits). Different shifts may start on the same day: the
    // service rejects the ones that would fall on the same days, so a rotation such as
    // "weeks 1, 3, 5" plus "weeks 2, 4" can begin together.
    uniqueIndex("schedule_assignments_dept_shift_start_idx")
      .on(table.department_id, table.shift_id, table.start_date)
      .where(sql`${table.target_type} = 'DEPARTMENT'`),
    uniqueIndex("schedule_assignments_group_shift_start_idx")
      .on(table.employee_group_id, table.shift_id, table.start_date)
      .where(sql`${table.target_type} = 'GROUP'`),
    uniqueIndex("schedule_assignments_employee_shift_start_idx")
      .on(table.employee_id, table.shift_id, table.start_date)
      .where(sql`${table.target_type} = 'EMPLOYEE'`),
  ]
);


// 25. RosterDay (`roster_days`)
// The locked record of what applied to an employee on a FINISHED day: which shift, its hours and
// breaks, and the department/groups at that time. Payroll and history read this, never today's live
// settings, so later edits cannot change the past. Append-only (see db:rls). The ids of the shift,
// assignment, branch and department are plain columns on purpose: the record must survive them
// being renamed, edited or deleted later.
export const roster_days = pgTable(
  "roster_days",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "restrict" }),
    work_date: date("work_date").notNull(),
    assignment_id: uuid("assignment_id"),
    shift_id: uuid("shift_id"),
    shift_name: varchar("shift_name", { length: 150 }),
    assigned_via: assignTargetEnum("assigned_via"),
    period_type: periodTypeEnum("period_type"),
    start_time: time("start_time", { precision: 0 }),
    end_time: time("end_time", { precision: 0 }),
    crosses_midnight: boolean("crosses_midnight"),
    // The timetable's punch windows as they were when the day was locked.
    checkin_start: time("checkin_start", { precision: 0 }),
    checkin_end: time("checkin_end", { precision: 0 }),
    checkout_start: time("checkout_start", { precision: 0 }),
    checkout_end: time("checkout_end", { precision: 0 }),
    // Leaving at or after this is not early; before it the full early time counts. Empty = the rule set's early grace.
    leave_from: time("leave_from", { precision: 0 }),
    // Minutes worked for a full day and for a half day. Empty = the working time, and half of it.
    full_day_minutes: integer("full_day_minutes"),
    half_day_minutes: integer("half_day_minutes"),
    is_flexible: boolean("is_flexible").default(false).notNull(),
    clock_in_required: boolean("clock_in_required").default(true).notNull(),
    // False: hours worked never make a day half or absent; checked in and out is a full day.
    day_hours_required: boolean("day_hours_required").default(true).notNull(),
    clock_out_required: boolean("clock_out_required").default(true).notNull(),
    unscheduled_time: jsonb("unscheduled_time").$type<UnscheduledTimeJson>(),
    breaks: jsonb("breaks")
      .$type<{ name: string; startTime: string; endTime: string }[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    day_type: varchar("day_type", { length: 10 }).default("WORKING").notNull(),
    holiday_name: varchar("holiday_name", { length: 150 }),
    branch_id: uuid("branch_id"),
    department_id: uuid("department_id"),
    group_ids: jsonb("group_ids").$type<string[]>().default(sql`'[]'::jsonb`).notNull(),
    conflict: boolean("conflict").default(false).notNull(),
    locked_at: timestamp("locked_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("roster_days_emp_date_idx").on(table.employee_id, table.work_date),
    index("roster_days_org_date_idx").on(table.organization_id, table.work_date),
  ]
);

export type BreakTime = typeof break_times.$inferSelect;
export type NewBreakTime = typeof break_times.$inferInsert;
export type TimeTable = typeof time_tables.$inferSelect;
export type NewTimeTable = typeof time_tables.$inferInsert;
export type TimeTableBreak = typeof time_table_breaks.$inferSelect;
export type NewTimeTableBreak = typeof time_table_breaks.$inferInsert;
export type Shift = typeof shifts.$inferSelect;
export type NewShift = typeof shifts.$inferInsert;
export type ShiftPeriodItem = typeof shift_period_items.$inferSelect;
export type NewShiftPeriodItem = typeof shift_period_items.$inferInsert;
export type ScheduleAssignment = typeof schedule_assignments.$inferSelect;
export type NewScheduleAssignment = typeof schedule_assignments.$inferInsert;
export type RosterDay = typeof roster_days.$inferSelect;
export type NewRosterDay = typeof roster_days.$inferInsert;
