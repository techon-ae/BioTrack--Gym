import {
  pgTable,
  uuid,
  varchar,
  integer,
  timestamp,
  date,
  bigserial,
  jsonb,
  boolean,
  smallint,
  text,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  punchStateEnum,
  verifyModeEnum,
  punchSourceEnum,
  dayStatusEnum,
} from "./enums";
import { organizations, branches, departments } from "./organizations";
import { employees } from "./employees";
import { devices } from "./devices";
import { shifts } from "./schedules";
import { rule_sets } from "./rules";
import { requests } from "./requests";

// 29. Punch (`punches`)
export const punches = pgTable(
  "punches",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    device_id: uuid("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
    employee_id: uuid("employee_id").references(() => employees.id, {
      onDelete: "set null",
    }),
    device_pin: varchar("device_pin", { length: 20 }),
    punched_at: timestamp("punched_at", { withTimezone: true }).notNull(),
    punch_state: punchStateEnum("punch_state").default("UNKNOWN").notNull(),
    verify_mode: verifyModeEnum("verify_mode"),
    source: punchSourceEnum("source").notNull(),
    request_id: uuid("request_id").references(() => requests.id, {
      onDelete: "set null",
    }),
    raw_payload: jsonb("raw_payload"),
    received_at: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("punches_device_pin_time_idx").on(
      table.device_id,
      table.device_pin,
      table.punched_at
    ),
    uniqueIndex("punches_request_id_idx").on(table.request_id),
    // Serves linking orphan punches to a newly registered/updated employee's PIN
    // (employees.service createEmployee/updateEmployee).
    index("punches_org_pin_idx").on(table.organization_id, table.device_pin),
    // Reports read a company's punches by time.
    index("punches_org_time_idx").on(table.organization_id, table.punched_at),
    // The attendance engine reads one employee's punches around one day.
    index("punches_employee_time_idx").on(table.employee_id, table.punched_at),
    // A device punch has a device and PIN; a manual punch comes from an approved request;
    // a web punch (app clock-in) has only the employee.
    // Kept here (it was only in the first migration) so `db:push` does not drop it.
    check(
      "punches_source_shape_chk",
      sql`(${table.source} IN ('DEVICE_PULL', 'DEVICE_PUSH') AND ${table.device_id} IS NOT NULL AND
          ${table.device_pin} IS NOT NULL AND ${table.request_id} IS NULL) OR
        (${table.source} = 'MANUAL' AND ${table.request_id} IS NOT NULL AND
          ${table.employee_id} IS NOT NULL AND ${table.device_id} IS NULL) OR
        (${table.source} = 'WEB' AND ${table.employee_id} IS NOT NULL AND
          ${table.device_id} IS NULL AND ${table.request_id} IS NULL)`
    ),
  ]
);

// 30. DailyAttendance (`daily_attendances`)
export const daily_attendances = pgTable(
  "daily_attendances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    work_date: date("work_date").notNull(),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    department_id: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    shift_id: uuid("shift_id").references(() => shifts.id, {
      onDelete: "set null",
    }),
    rule_set_id: uuid("rule_set_id").references(() => rule_sets.id, {
      onDelete: "set null",
    }),
    status: dayStatusEnum("status").notNull(),
    // WORKING, WEEKEND or HOLIDAY for that day (same words as roster_days.day_type).
    day_type: varchar("day_type", { length: 10 }).default("WORKING").notNull(),
    // True while the day is still running (today): the result can still change.
    provisional: boolean("provisional").default(false).notNull(),
    // The shift has ended but the day is still open for late punches.
    shift_over: boolean("shift_over").default(false).notNull(),
    first_in_at: timestamp("first_in_at", { withTimezone: true }),
    last_out_at: timestamp("last_out_at", { withTimezone: true }),
    // Working time the shift asked for. Null: the day was worked out before this was saved.
    scheduled_minutes: integer("scheduled_minutes"),
    worked_minutes: integer("worked_minutes").default(0).notNull(),
    break_minutes: integer("break_minutes").default(0).notNull(),
    late_minutes: integer("late_minutes").default(0).notNull(),
    early_leave_minutes: integer("early_leave_minutes").default(0).notNull(),
    overtime_minutes: integer("overtime_minutes").default(0).notNull(),
    // overtime_minutes split into the rule set's levels (they add up to it).
    ot_level1_minutes: integer("ot_level1_minutes").default(0).notNull(),
    ot_level2_minutes: integer("ot_level2_minutes").default(0).notNull(),
    ot_level3_minutes: integer("ot_level3_minutes").default(0).notNull(),
    leave_request_id: uuid("leave_request_id").references(() => requests.id, {
      onDelete: "set null",
    }),
    calculated_at: timestamp("calculated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("daily_attendances_emp_date_idx").on(
      table.employee_id,
      table.work_date
    ),
    // Lists and reports read a company's days by date.
    index("daily_attendances_org_date_idx").on(table.organization_id, table.work_date),
    // Reports for one branch.
    index("daily_attendances_org_branch_date_idx").on(table.organization_id, table.branch_id, table.work_date),
    // The spec's (organization, branch, department) foreign key is left out on purpose:
    // drizzle-kit push adds foreign keys before new indexes, so the unique index it needs
    // would not exist yet and push would fail. The engine always copies a matching pair
    // (both from the locked roster, or both from the employee).
    check(
      "daily_attendances_day_type_chk",
      sql`${table.day_type} IN ('WORKING', 'WEEKEND', 'HOLIDAY')`
    ),
    // LEAVE always points at the approved leave request, and only LEAVE does.
    check(
      "daily_attendances_leave_chk",
      sql`(${table.status} = 'LEAVE') = (${table.leave_request_id} IS NOT NULL)`
    ),
    check(
      "daily_attendances_minutes_chk",
      sql`${table.worked_minutes} >= 0 AND ${table.break_minutes} >= 0 AND ${table.late_minutes} >= 0 AND
        ${table.early_leave_minutes} >= 0 AND ${table.overtime_minutes} >= 0`
    ),
    check(
      "daily_attendances_span_chk",
      sql`${table.first_in_at} IS NULL OR ${table.last_out_at} IS NULL OR ${table.last_out_at} >= ${table.first_in_at}`
    ),
  ]
);

// 31. Attendance recalculation queue: an employee-day whose inputs changed and must be recomputed.
// Writers always upsert (queued_at moves forward), so a change made while the day is being
// computed is never lost: the consumer deletes the row only if queued_at is still what it claimed.
export const attendance_recalc_queue = pgTable(
  "attendance_recalc_queue",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    work_date: date("work_date").notNull(),
    queued_at: timestamp("queued_at", { withTimezone: true }).defaultNow().notNull(),
    // Failed tries so far, the claim that keeps other workers away, and when to try again.
    attempts: smallint("attempts").default(0).notNull(),
    lease_until: timestamp("lease_until", { withTimezone: true }),
    not_before: timestamp("not_before", { withTimezone: true }).defaultNow().notNull(),
    last_error: text("last_error"),
  },
  (table) => [
    uniqueIndex("attendance_recalc_emp_date_idx").on(table.employee_id, table.work_date),
    index("attendance_recalc_not_before_idx").on(table.not_before),
  ]
);

// 32. Attendance sweep cursor: the last date whose days were queued for every employee of a
// company. The sweep moves it forward, which writes absent days and backfills history.
export const attendance_sweeps = pgTable("attendance_sweeps", {
  organization_id: uuid("organization_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  swept_through: date("swept_through").notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Punch = typeof punches.$inferSelect;
export type NewPunch = typeof punches.$inferInsert;
export type DailyAttendance = typeof daily_attendances.$inferSelect;
export type NewDailyAttendance = typeof daily_attendances.$inferInsert;

