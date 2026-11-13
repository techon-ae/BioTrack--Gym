import {
  pgTable,
  uuid,
  varchar,
  text,
  date,
  timestamp,
  uniqueIndex,
  primaryKey,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { employeeStatusEnum } from "./enums";
import { organizations, branches, departments, designations } from "./organizations";

// 7. Employee (`employees`)
export const employees = pgTable(
  "employees",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_code: varchar("employee_code", { length: 50 }).notNull(),
    device_pin: varchar("device_pin", { length: 20 }).notNull(),
    first_name: varchar("first_name", { length: 100 }).notNull(),
    last_name: varchar("last_name", { length: 100 }),
    email: varchar("email", { length: 200 }),
    phone: varchar("phone", { length: 40 }),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    department_id: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    designation_id: uuid("designation_id").references(() => designations.id, {
      onDelete: "set null",
    }),
    join_date: date("join_date"),
    end_date: date("end_date"),
    status: employeeStatusEnum("status").default("ACTIVE").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("employees_org_code_idx").on(table.organization_id, table.employee_code),
    uniqueIndex("employees_org_pin_idx")
      .on(table.organization_id, table.device_pin)
      .where(sql`${table.status} != 'TERMINATED'`),
    // Letters and digits only: every machine brand accepts that much. Stricter brand rules
    // (ZKTeco: digits only) are checked in code, per machine (packages/shared/src/pins.ts).
    check("employees_pin_format_chk", sql`${table.device_pin} ~ '^[A-Za-z0-9]{1,20}$'`),
  ]
);

// 8. EmployeeGroup (`employee_groups`)
export const employee_groups = pgTable(
  "employee_groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 150 }).notNull(),
    description: text("description"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("employee_groups_org_name_idx").on(table.organization_id, table.name),
  ]
);

// 9. EmployeeGroupMember (`employee_group_members`)
export const employee_group_members = pgTable(
  "employee_group_members",
  {
    employee_group_id: uuid("employee_group_id")
      .notNull()
      .references(() => employee_groups.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.employee_group_id, table.employee_id] }),
  ]
);

export type Employee = typeof employees.$inferSelect;
export type NewEmployee = typeof employees.$inferInsert;
export type EmployeeGroup = typeof employee_groups.$inferSelect;
export type NewEmployeeGroup = typeof employee_groups.$inferInsert;
export type EmployeeGroupMember = typeof employee_group_members.$inferSelect;
export type NewEmployeeGroupMember = typeof employee_group_members.$inferInsert;

