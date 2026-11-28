import {
  pgTable,
  uuid,
  boolean,
  timestamp,
  text,
  varchar,
  index,
  check,
  integer,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  requestTypeEnum,
  requestStatusEnum,
  punchStateEnum,
  requestActionEnum,
} from "./enums";
import { organizations } from "./organizations";
import { bytea } from "./columns";
import { employees } from "./employees";
import { schedule_assignments, shifts } from "./schedules";
import { users } from "./auth";

// 31. Request (`requests`)
// The leave-overlap EXCLUDE rule and the "approver is not the employee" trigger need
// btree_gist / plpgsql, which `db:push` cannot create: they live in setup-roles.ts (`db:rls`).
export const requests = pgTable(
  "requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    type: requestTypeEnum("type").notNull(),
    status: requestStatusEnum("status").default("PENDING").notNull(),
    start_at: timestamp("start_at", { withTimezone: true }),
    end_at: timestamp("end_at", { withTimezone: true }),
    punch_time: timestamp("punch_time", { withTimezone: true }),
    punch_state: punchStateEnum("punch_state"),
    // Leave only: SICK, CASUAL, ANNUAL ... (LEAVE_TYPES in @biometric/shared). Null for older requests.
    leave_type: varchar("leave_type", { length: 20 }),
    // Shift change only: the shift asked for, and the temporary assignment its approval made.
    shift_id: uuid("shift_id").references(() => shifts.id, { onDelete: "set null" }),
    assignment_id: uuid("assignment_id").references(() => schedule_assignments.id, { onDelete: "set null" }),
    reason: text("reason"),
    auto_approved: boolean("auto_approved").default(false).notNull(),
    created_by_user_id: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decided_by_user_id: uuid("decided_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decided_at: timestamp("decided_at", { withTimezone: true }),
    // Two-step approval (organizations.two_step_approval): the manager's step. The status stays PENDING until HR decides.
    manager_approved_by_user_id: uuid("manager_approved_by_user_id").references(() => users.id, { onDelete: "set null" }),
    manager_approved_at: timestamp("manager_approved_at", { withTimezone: true }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("requests_org_type_status_idx").on(
      table.organization_id,
      table.type,
      table.status,
      table.created_at
    ),
    index("requests_employee_type_idx").on(table.employee_id, table.type),
    // A manual log is one punch (time + state); the other three are a time range.
    check(
      "requests_shape_chk",
      sql`(${table.type} = 'MANUAL_LOG' AND ${table.punch_time} IS NOT NULL AND ${table.punch_state} IS NOT NULL
          AND ${table.start_at} IS NULL AND ${table.end_at} IS NULL) OR
        (${table.type} <> 'MANUAL_LOG' AND ${table.start_at} IS NOT NULL AND ${table.end_at} IS NOT NULL
          AND ${table.end_at} > ${table.start_at} AND ${table.punch_time} IS NULL AND ${table.punch_state} IS NULL)`
    ),
    // PENDING has no decision; every decided status says who and when.
    check(
      "requests_decision_chk",
      sql`(${table.status} = 'PENDING' AND ${table.decided_by_user_id} IS NULL AND ${table.decided_at} IS NULL) OR
        (${table.status} <> 'PENDING' AND ${table.decided_at} IS NOT NULL)`
    ),
  ]
);

// 32. RequestHistory (`request_histories`). Append-only (trigger in setup-roles.ts).
export const request_histories = pgTable(
  "request_histories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    request_id: uuid("request_id")
      .notNull()
      .references(() => requests.id, { onDelete: "cascade" }),
    action: requestActionEnum("action").notNull(),
    by_user_id: uuid("by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    note: text("note"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("request_histories_request_idx").on(table.request_id, table.created_at)]
);

// Files on a request (PDF, JPEG, PNG). Kept apart so request lists never carry file bytes.
export const request_attachments = pgTable(
  "request_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    request_id: uuid("request_id")
      .notNull()
      .references(() => requests.id, { onDelete: "cascade" }),
    file_name: varchar("file_name", { length: 150 }).notNull(),
    content_type: varchar("content_type", { length: 50 }).notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    uploaded_by_user_id: uuid("uploaded_by_user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("request_attachments_request_idx").on(table.request_id, table.created_at),
    check("request_attachments_size_chk", sql`${table.size} > 0 AND ${table.size} <= 5242880`),
  ]
);

export type Request = typeof requests.$inferSelect;
export type NewRequest = typeof requests.$inferInsert;
export type RequestHistory = typeof request_histories.$inferSelect;
export type NewRequestHistory = typeof request_histories.$inferInsert;
