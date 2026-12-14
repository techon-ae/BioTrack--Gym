import {
  pgTable,
  uuid,
  varchar,
  timestamp,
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
} from "./enums";
import { organizations } from "./organizations";
import { employees } from "./employees";
import { devices } from "./devices";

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
    raw_payload: jsonb("raw_payload"),
    received_at: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("punches_device_pin_time_idx").on(
      table.device_id,
      table.device_pin,
      table.punched_at
    ),
    // Serves linking orphan punches to a newly registered/updated employee's PIN
    // (employees.service createEmployee/updateEmployee).
    index("punches_org_pin_idx").on(table.organization_id, table.device_pin),
    // Reports read a company's punches by time.
    index("punches_org_time_idx").on(table.organization_id, table.punched_at),
    // The person log reads one person's punches by time.
    index("punches_employee_time_idx").on(table.employee_id, table.punched_at),
    // A device punch has a device and PIN; a manual entrance has the person and no device.
    check(
      "punches_source_shape_chk",
      sql`(${table.source} IN ('DEVICE_PULL', 'DEVICE_PUSH') AND ${table.device_id} IS NOT NULL AND
          ${table.device_pin} IS NOT NULL) OR
        (${table.source} = 'MANUAL' AND ${table.employee_id} IS NOT NULL AND ${table.device_id} IS NULL)`
    ),
  ]
);

export type Punch = typeof punches.$inferSelect;
export type NewPunch = typeof punches.$inferInsert;
