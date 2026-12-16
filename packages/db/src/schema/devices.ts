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
  date,
  jsonb,
  uniqueIndex,
  index,
  check,
  pgSequence,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { connectionModeEnum, deviceRoleEnum } from "./enums";
import { organizations, branches } from "./organizations";
import { members } from "./members";
import { users } from "./auth";

// 14b. Area (`areas`): a zone inside a branch (Main floor, Pool) that groups doors and devices.
export const areas = pgTable(
  "areas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("areas_org_branch_name_idx").on(table.organization_id, table.branch_id, table.name)]
);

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
    // Send the branch's members (PIN and name) to this machine and remove leavers.
    // Off by default so nothing changes on real hardware until an admin switches it on.
    sync_users: boolean("sync_users").default(false).notNull(),
    // People enrolled on this terminal who have no member yet become members (department
    // "Unassigned"). On by default, as it always worked; switch off so test enrolments and
    // visitors stay off the member list (their punches are still kept, unmatched).
    import_users: boolean("import_users").default(true).notNull(),
    // Last time the API's live link to this terminal was up. While it is recent, the pull worker
    // reads the terminal less often, so the two do not fight over the terminal's few connections.
    live_link_at: timestamp("live_link_at", { withTimezone: true }),
    is_active: boolean("is_active").default(true).notNull(),
    // Removed by an admin. A device with punches cannot be deleted (punches keep their device), so it
    // is kept with this set: hidden everywhere, never synced, and its name and serial number are free again.
    removed_at: timestamp("removed_at", { withTimezone: true }),
    // Zone of the gym this device sits in (optional).
    area_id: uuid("area_id").references(() => areas.id, { onDelete: "set null" }),
    // Licence of the machine as the gym records it. The software only stores it; no terminal command sets it.
    license_number: varchar("license_number", { length: 120 }),
    license_expires_on: date("license_expires_on"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("devices_org_name_active_idx").on(table.organization_id, table.name).where(sql`${table.removed_at} IS NULL`),
    uniqueIndex("devices_serial_active_idx").on(table.serial_number).where(sql`${table.removed_at} IS NULL`),
  ]
);

// 15b. Numbers for device commands sent from the website (reboot, open door, ...). On a push (ADMS)
// machine the command id on the wire is `command_seq * 10 + 9`.
export const device_command_seq = pgSequence("device_command_seq", { startWith: 1, increment: 1 });

// 15c. DeviceCommand (`device_commands`): one command someone sent to one machine, and what came of it.
// A machine the server connects to (TCP) answers at once; a push machine takes it on its next poll.
export const device_commands = pgTable(
  "device_commands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    device_id: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    // REBOOT, INFO, OPEN_DOOR, ENROLL, CUSTOM, IMPORT_USERS, IMPORT_LOGS, CLEAR_ATTENDANCE, ...
    kind: varchar("kind", { length: 30 }).notNull(),
    // What was asked (door number, seconds, PIN...). Never holds secrets.
    params: jsonb("params").$type<Record<string, unknown>>(),
    // PENDING: waiting for a push machine's next poll. SENT: given to it, no answer yet.
    // DONE: the machine confirmed. FAILED: it refused, could not be reached, or never answered.
    state: varchar("state", { length: 12 }).default("PENDING").notNull(),
    command_seq: bigint("command_seq", { mode: "number" })
      .default(sql`nextval('device_command_seq')`)
      .notNull(),
    // The exact command line for a push machine.
    line: text("line"),
    result: text("result"),
    requested_by_user_id: uuid("requested_by_user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    sent_at: timestamp("sent_at", { withTimezone: true }),
    finished_at: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("device_commands_seq_idx").on(table.command_seq),
    index("device_commands_device_created_idx").on(table.device_id, table.created_at),
    index("device_commands_device_state_idx").on(table.device_id, table.state),
    check("device_commands_state_chk", sql`${table.state} IN ('PENDING', 'SENT', 'DONE', 'FAILED')`),
  ]
);

// 18b. Numbers for user-sync commands. Each change to a device_users row takes a new one,
// so a late answer from the machine about an older change is recognised and ignored.
export const device_user_cmd_seq = pgSequence("device_user_cmd_seq", { startWith: 1, increment: 1 });

// 18c. DeviceUser (`device_users`): one member on one machine, as we want it and as we last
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
    member_id: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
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
    // ZKTeco ADMS: when the member's photo was last sent to this machine as their face. A photo
    // saved later (`member_photos.updated_at`) is sent again.
    photo_sent_at: timestamp("photo_sent_at", { withTimezone: true }),
    // Door access follows the plan: this member has no right to enter now, so they are kept off a
    // push (ADMS) machine, which cannot switch a person off without deleting them.
    access_blocked: boolean("access_blocked").default(false).notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("device_users_device_member_idx").on(table.device_id, table.member_id),
    uniqueIndex("device_users_command_seq_idx").on(table.command_seq),
    index("device_users_device_state_idx").on(table.device_id, table.state),
    index("device_users_member_idx").on(table.member_id),
    check("device_users_wanted_chk", sql`${table.wanted} IN ('PRESENT', 'ABSENT')`),
    check(
      "device_users_state_chk",
      sql`${table.state} IN ('PENDING', 'SENT', 'DONE', 'FAILED', 'UNSUPPORTED')`
    ),
  ]
);

// 18d. DeviceRemoval (`device_removals`): a member was deleted in the app and their User ID must also leave the
// terminals of their branch that cannot be reached at that moment (Timmy terminals connect to us). Open until the
// terminal confirms (or the person is no longer on it). Survives restarts, so nobody comes back as a member.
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
