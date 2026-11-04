import {
  pgTable,
  uuid,
  boolean,
  timestamp,
  text,
} from "drizzle-orm/pg-core";
import {
  requestTypeEnum,
  requestStatusEnum,
  punchStateEnum,
  requestActionEnum,
} from "./enums";
import { organizations } from "./organizations";
import { employees } from "./employees";
import { users } from "./auth";

// 31. Request (`requests`)
export const requests = pgTable("requests", {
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
  reason: text("reason"),
  auto_approved: boolean("auto_approved").default(false).notNull(),
  created_by_user_id: uuid("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  decided_by_user_id: uuid("decided_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  decided_at: timestamp("decided_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// 32. RequestHistory (`request_histories`)
export const request_histories = pgTable("request_histories", {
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
});

export type Request = typeof requests.$inferSelect;
export type NewRequest = typeof requests.$inferInsert;
export type RequestHistory = typeof request_histories.$inferSelect;
export type NewRequestHistory = typeof request_histories.$inferInsert;

