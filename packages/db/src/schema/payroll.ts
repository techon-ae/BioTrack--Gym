import { pgTable, uuid, varchar, numeric, date, text, timestamp, uniqueIndex, index, check, primaryKey } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizations } from "./organizations";
import { employees } from "./employees";
import { users } from "./auth";

// Basic monthly salary from a date on. A change is a new row, so earlier amounts are kept.
// The employee key does not cascade: someone with salary records is ended, not deleted.
export const employee_salaries = pgTable(
  "employee_salaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id),
    effective_from: date("effective_from").notNull(),
    amount: numeric("amount", { precision: 13, scale: 3 }).notNull(),
    created_by_user_id: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("employee_salaries_employee_date_idx").on(table.employee_id, table.effective_from),
    index("employee_salaries_org_idx").on(table.organization_id, table.employee_id),
    check("employee_salaries_amount_chk", sql`${table.amount} > 0`),
  ]
);

// How one person is paid. The account number is sealed (AES-GCM) with a server secret; only its
// last four characters are readable in the database.
export const employee_payment_details = pgTable(
  "employee_payment_details",
  {
    employee_id: uuid("employee_id")
      .primaryKey()
      .references(() => employees.id, { onDelete: "cascade" }),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    method: varchar("method", { length: 20 }).notNull(),
    bank_name: varchar("bank_name", { length: 100 }),
    account_holder: varchar("account_holder", { length: 100 }),
    account_number_sealed: text("account_number_sealed"),
    account_last4: varchar("account_last4", { length: 4 }),
    updated_by_user_id: uuid("updated_by_user_id").references(() => users.id, { onDelete: "set null" }),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check("employee_payment_method_chk", sql`${table.method} IN ('BANK_TRANSFER', 'CASH', 'CHEQUE')`),
    check(
      "employee_payment_bank_chk",
      sql`${table.method} <> 'BANK_TRANSFER' OR (${table.bank_name} IS NOT NULL AND ${table.account_holder} IS NOT NULL AND ${table.account_number_sealed} IS NOT NULL)`
    ),
  ]
);

// Named salary formulas of a company. The expression is read by `parseFormula` in shared and is never
// run as code. Names differing only in case are refused by the service.
export const payroll_formulas = pgTable(
  "payroll_formulas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 60 }).notNull(),
    kind: varchar("kind", { length: 12 }).notNull(),
    effect: varchar("effect", { length: 8 }).notNull(),
    leave_type: varchar("leave_type", { length: 20 }),
    expression: varchar("expression", { length: 500 }).notNull(),
    remarks: varchar("remarks", { length: 200 }),
    updated_by_user_id: uuid("updated_by_user_id").references(() => users.id, { onDelete: "set null" }),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("payroll_formulas_org_name_idx").on(table.organization_id, table.name),
    check("payroll_formulas_kind_chk", sql`${table.kind} IN ('OVERTIME', 'EXCEPTION', 'LEAVE', 'INCREASE', 'DEDUCTION')`),
    check("payroll_formulas_effect_chk", sql`${table.effect} IN ('ADD', 'SUBTRACT')`),
    check("payroll_formulas_leave_chk", sql`(${table.kind} = 'LEAVE') = (${table.leave_type} IS NOT NULL)`),
  ]
);

// The payroll structure: which formulas apply to each person. The basic salary is in
// employee_salaries. A formula somebody has cannot be deleted.
export const employee_formulas = pgTable(
  "employee_formulas",
  {
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    formula_id: uuid("formula_id")
      .notNull()
      .references(() => payroll_formulas.id),
  },
  (table) => [
    primaryKey({ columns: [table.employee_id, table.formula_id] }),
    index("employee_formulas_formula_idx").on(table.organization_id, table.formula_id),
  ]
);
