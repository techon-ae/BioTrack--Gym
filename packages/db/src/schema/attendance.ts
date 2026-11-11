import {
  pgTable,
  uuid,
  varchar,
  integer,
  timestamp,
  date,
  bigserial,
  jsonb,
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
    // A device punch has a device and PIN; a manual punch comes from an approved request.
    // Kept here (it was only in the first migration) so `db:push` does not drop it.
    check(
      "punches_source_shape_chk",
      sql`(${table.source} IN ('DEVICE_PULL', 'DEVICE_PUSH') AND ${table.device_id} IS NOT NULL AND
          ${table.device_pin} IS NOT NULL AND ${table.request_id} IS NULL) OR
        (${table.source} = 'MANUAL' AND ${table.request_id} IS NOT NULL AND
          ${table.employee_id} IS NOT NULL AND ${table.device_id} IS NULL)`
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
    first_in_at: timestamp("first_in_at", { withTimezone: true }),
    last_out_at: timestamp("last_out_at", { withTimezone: true }),
    worked_minutes: integer("worked_minutes").default(0).notNull(),
    break_minutes: integer("break_minutes").default(0).notNull(),
    late_minutes: integer("late_minutes").default(0).notNull(),
    early_leave_minutes: integer("early_leave_minutes").default(0).notNull(),
    overtime_minutes: integer("overtime_minutes").default(0).notNull(),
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
  ]
);

// 31. Attendance recalculation queue: a day whose punches changed and must be recomputed.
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
  },
  (table) => [
    uniqueIndex("attendance_recalc_emp_date_idx").on(table.employee_id, table.work_date),
  ]
);

export type Punch = typeof punches.$inferSelect;
export type NewPunch = typeof punches.$inferInsert;
export type DailyAttendance = typeof daily_attendances.$inferSelect;
export type NewDailyAttendance = typeof daily_attendances.$inferInsert;

