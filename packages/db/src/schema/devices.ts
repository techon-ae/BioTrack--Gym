import {
  pgTable,
  uuid,
  varchar,
  integer,
  boolean,
  timestamp,
  text,
  bigint,
  smallint,
  uniqueIndex,
  index,
  check,
  pgSequence,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { connectionModeEnum, deviceRoleEnum, messageKindEnum, deliveryStatusEnum } from "./enums";
import { organizations, branches, departments, designations } from "./organizations";
import { users } from "./auth";
import { employees } from "./employees";

// 15. Device (`devices`)
export const devices = pgTable(
  "devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 150 }).notNull(),
    serial_number: varchar("serial_number", { length: 100 }).notNull(),
    secret_hash: varchar("secret_hash", { length: 255 }),
    secret_rotated_at: timestamp("secret_rotated_at", { withTimezone: true }),
    ip_address: varchar("ip_address", { length: 45 }),
    port: integer("port").default(4370).notNull(),
    connection_mode: connectionModeEnum("connection_mode").default("PUSH").notNull(),
    // Which driver understands this device (GENERIC_JSON today; brand protocols later).
    protocol: varchar("protocol", { length: 30 }).default("GENERIC_JSON").notNull(),
    roles: deviceRoleEnum("roles").array().default(sql`'{}'::device_role[]`),
    firmware_version: varchar("firmware_version", { length: 50 }),
    last_seen_at: timestamp("last_seen_at", { withTimezone: true }),
    last_sync_at: timestamp("last_sync_at", { withTimezone: true }),
    last_sync_error: text("last_sync_error"),
    // Worker lease: while in the future, another worker copy owns this device (pull mode).
    pull_lease_until: timestamp("pull_lease_until", { withTimezone: true }),
    // Web admin password of a device the server logs in to (Timmy terminals). Never sent back by the API.
    device_password: varchar("device_password", { length: 255 }),
    // Send the branch's employees (PIN and name) to this machine and remove leavers.
    // Off by default so nothing changes on real hardware until an admin switches it on.
    sync_users: boolean("sync_users").default(false).notNull(),
    // People enrolled on this terminal who have no employee yet become employees (department
    // "Unassigned"). On by default, as it always worked; switch off so test enrolments and
    // visitors stay off the employee list (their punches are still kept, unmatched).
    import_users: boolean("import_users").default(true).notNull(),
    // Last time the API's live link to this terminal was up. While it is recent, the pull worker
    // reads the terminal less often, so the two do not fight over the terminal's few connections.
    live_link_at: timestamp("live_link_at", { withTimezone: true }),
    is_active: boolean("is_active").default(true).notNull(),
    // Removed by an admin. A device with punches cannot be deleted (punches keep their device), so it
    // is kept with this set: hidden everywhere, never synced, and its name and serial number are free again.
    removed_at: timestamp("removed_at", { withTimezone: true }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("devices_org_name_active_idx").on(table.organization_id, table.name).where(sql`${table.removed_at} IS NULL`),
    uniqueIndex("devices_serial_active_idx").on(table.serial_number).where(sql`${table.removed_at} IS NULL`),
  ]
);

// 16. Message (`messages`)
export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    kind: messageKindEnum("kind").notNull(),
    content: text("content").notNull(),
    starts_at: timestamp("starts_at", { withTimezone: true }).defaultNow().notNull(),
    duration_minutes: integer("duration_minutes").notNull(),
    created_by_user_id: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check("messages_duration_chk", sql`${table.duration_minutes} > 0`),
    index("messages_org_created_idx").on(table.organization_id, table.created_at),
  ]
);

// 17. MessageTarget (`message_targets`)
export const message_targets = pgTable(
  "message_targets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    message_id: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    branch_id: uuid("branch_id").references(() => branches.id, { onDelete: "cascade" }),
    department_id: uuid("department_id").references(() => departments.id, {
      onDelete: "cascade",
    }),
    designation_id: uuid("designation_id").references(() => designations.id, {
      onDelete: "cascade",
    }),
    employee_id: uuid("employee_id").references(() => employees.id, {
      onDelete: "cascade",
    }),
  },
  (table) => [
    // Exactly one target column is filled per row.
    check(
      "message_targets_one_target_chk",
      sql`(
        (${table.branch_id} IS NOT NULL)::int +
        (${table.department_id} IS NOT NULL)::int +
        (${table.designation_id} IS NOT NULL)::int +
        (${table.employee_id} IS NOT NULL)::int
      ) = 1`
    ),
    // The same target cannot be added to a message twice.
    uniqueIndex("message_targets_branch_idx")
      .on(table.message_id, table.branch_id)
      .where(sql`${table.branch_id} IS NOT NULL`),
    uniqueIndex("message_targets_department_idx")
      .on(table.message_id, table.department_id)
      .where(sql`${table.department_id} IS NOT NULL`),
    uniqueIndex("message_targets_designation_idx")
      .on(table.message_id, table.designation_id)
      .where(sql`${table.designation_id} IS NOT NULL`),
    uniqueIndex("message_targets_employee_idx")
      .on(table.message_id, table.employee_id)
      .where(sql`${table.employee_id} IS NOT NULL`),
  ]
);

// 18. MessageDelivery (`message_deliveries`)
export const message_deliveries = pgTable(
  "message_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    message_id: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    device_id: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    // Numeric id the device protocol addresses this delivery by (database-generated).
    command_id: integer("command_id").generatedAlwaysAsIdentity(),
    status: deliveryStatusEnum("status").default("PENDING").notNull(),
    sent_at: timestamp("sent_at", { withTimezone: true }),
    error: text("error"),
  },
  (table) => [
    uniqueIndex("message_deliveries_command_id_idx").on(table.command_id),
    // One delivery per message and device.
    uniqueIndex("message_deliveries_msg_device_idx").on(
      table.message_id,
      table.device_id
    ),
    // Serves the "what is waiting for this device" poll.
    index("message_deliveries_device_status_idx").on(table.device_id, table.status),
    // A SENT delivery must record when it was sent.
    check(
      "message_deliveries_sent_chk",
      sql`${table.status} <> 'SENT' OR ${table.sent_at} IS NOT NULL`
    ),
  ]
);

// 18b. Numbers for user-sync commands. Each change to a device_users row takes a new one,
// so a late answer from the machine about an older change is recognised and ignored.
export const device_user_cmd_seq = pgSequence("device_user_cmd_seq", { startWith: 1, increment: 1 });

// 18c. DeviceUser (`device_users`): one employee on one machine, as we want it and as we last
// heard from the machine. PENDING rows are the work queue (latest change wins).
export const device_users = pgTable(
  "device_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    device_id: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    // The PIN that should be on the machine, and the one to delete first after a PIN change.
    pin: varchar("pin", { length: 20 }).notNull(),
    previous_pin: varchar("previous_pin", { length: 20 }),
    name: varchar("name", { length: 100 }).notNull(),
    // PRESENT: should be on the machine. ABSENT: should be removed from it.
    wanted: varchar("wanted", { length: 10 }).notNull(),
    // PENDING: waiting to be sent. SENT: sent, no answer yet. DONE: the machine confirmed.
    // FAILED: the machine refused. UNSUPPORTED: this machine type cannot take it.
    state: varchar("state", { length: 12 }).default("PENDING").notNull(),
    command_seq: bigint("command_seq", { mode: "number" })
      .default(sql`nextval('device_user_cmd_seq')`)
      .notNull(),
    attempts: smallint("attempts").default(0).notNull(),
    lease_until: timestamp("lease_until", { withTimezone: true }),
    not_before: timestamp("not_before", { withTimezone: true }).defaultNow().notNull(),
    last_error: text("last_error"),
    done_at: timestamp("done_at", { withTimezone: true }),
    // ZKTeco ADMS: when the employee's photo was last sent to this machine as their face. A photo
    // saved later (`employee_photos.updated_at`) is sent again.
    photo_sent_at: timestamp("photo_sent_at", { withTimezone: true }),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("device_users_device_employee_idx").on(table.device_id, table.employee_id),
    uniqueIndex("device_users_command_seq_idx").on(table.command_seq),
    index("device_users_device_state_idx").on(table.device_id, table.state),
    index("device_users_employee_idx").on(table.employee_id),
    check("device_users_wanted_chk", sql`${table.wanted} IN ('PRESENT', 'ABSENT')`),
    check(
      "device_users_state_chk",
      sql`${table.state} IN ('PENDING', 'SENT', 'DONE', 'FAILED', 'UNSUPPORTED')`
    ),
  ]
);

// 18d. DeviceRemoval (`device_removals`): an employee was deleted in the app and their User ID must also leave the
// terminals of their branch that cannot be reached at that moment (Timmy terminals connect to us). Open until the
// terminal confirms (or the person is no longer on it). Survives restarts, so nobody comes back as an employee.
export const device_removals = pgTable(
  "device_removals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    pin: varchar("pin", { length: 20 }).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    done_at: timestamp("done_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("device_removals_branch_pin_idx").on(table.organization_id, table.branch_id, table.pin)]
);

export type DeviceUser = typeof device_users.$inferSelect;
export type Device = typeof devices.$inferSelect;
export type NewDevice = typeof devices.$inferInsert;
export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;
export type MessageTarget = typeof message_targets.$inferSelect;
export type NewMessageTarget = typeof message_targets.$inferInsert;
export type MessageDelivery = typeof message_deliveries.$inferSelect;
export type NewMessageDelivery = typeof message_deliveries.$inferInsert;
