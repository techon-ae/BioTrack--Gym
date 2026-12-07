import { pgTable, uuid, varchar, numeric, date, text, timestamp, uniqueIndex, index, check, primaryKey, jsonb, boolean, smallint, integer } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizations } from "./organizations";
import { employees } from "./employees";
import { users } from "./auth";
import { bytea } from "./columns";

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

// One calculation of a month. A draft can be calculated again; a final one is left as it is until the
// Company Admin reopens it.
export const payroll_runs = pgTable(
  "payroll_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    month: varchar("month", { length: 7 }).notNull(),
    status: varchar("status", { length: 8 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    // Employed in the month with no salary, so not calculated: [{employeeId, name, code}].
    left_out: jsonb("left_out").notNull().default([]),
    calculated_at: timestamp("calculated_at", { withTimezone: true }).defaultNow().notNull(),
    calculated_by_user_id: uuid("calculated_by_user_id").references(() => users.id, { onDelete: "set null" }),
    // Set when one-off pay of the month changes after the draft was calculated: calculate again first.
    inputs_changed_at: timestamp("inputs_changed_at", { withTimezone: true }),
    finalised_at: timestamp("finalised_at", { withTimezone: true }),
    finalised_by_user_id: uuid("finalised_by_user_id").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [
    uniqueIndex("payroll_runs_org_month_idx").on(table.organization_id, table.month),
    check("payroll_runs_status_chk", sql`${table.status} IN ('DRAFT', 'FINAL')`),
    check("payroll_runs_final_chk", sql`(${table.status} = 'FINAL') = (${table.finalised_at} IS NOT NULL)`),
  ]
);

// One person's pay in a run, with its own copy of the name, salary, formulas and attendance figures,
// so later changes do not reach back. Like salaries, the employee key does not cascade.
export const payroll_run_lines = pgTable(
  "payroll_run_lines",
  {
    run_id: uuid("run_id")
      .notNull()
      .references(() => payroll_runs.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_name: varchar("employee_name", { length: 201 }).notNull(),
    employee_code: varchar("employee_code", { length: 50 }).notNull(),
    branch_name: varchar("branch_name", { length: 200 }),
    department_name: varchar("department_name", { length: 200 }),
    basic: numeric("basic", { precision: 13, scale: 3 }).notNull(),
    additions: numeric("additions", { precision: 14, scale: 3 }).notNull(),
    deductions: numeric("deductions", { precision: 14, scale: 3 }).notNull(),
    // Below zero when the deductions are more than the pay, which stops the run being finalised.
    net: numeric("net", { precision: 14, scale: 3 }).notNull(),
    problems: jsonb("problems").notNull().default([]),
    warnings: jsonb("warnings").notNull().default([]),
    details: jsonb("details").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.run_id, table.employee_id] }),
    index("payroll_run_lines_org_idx").on(table.organization_id, table.employee_id),
  ]
);

// One-off pay for one person and month: an extra (adds or takes away), a salary advance (paid in its
// month, taken back whole the next) or a reimbursement (with receipts). It cannot change once a month
// it touches is finalised. The employee key does not cascade, like salaries.
export const payroll_entries = pgTable(
  "payroll_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id),
    month: varchar("month", { length: 7 }).notNull(),
    kind: varchar("kind", { length: 14 }).notNull(),
    name: varchar("name", { length: 60 }).notNull(),
    effect: varchar("effect", { length: 8 }).notNull(),
    amount: numeric("amount", { precision: 13, scale: 3 }).notNull(),
    note: varchar("note", { length: 300 }),
    created_by_user_id: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("payroll_entries_org_month_idx").on(table.organization_id, table.month),
    index("payroll_entries_employee_idx").on(table.employee_id),
    check("payroll_entries_kind_chk", sql`${table.kind} IN ('EXTRA', 'ADVANCE', 'REIMBURSEMENT')`),
    check("payroll_entries_effect_chk", sql`${table.effect} IN ('ADD', 'SUBTRACT') AND (${table.kind} = 'EXTRA' OR ${table.effect} = 'ADD')`),
    check("payroll_entries_amount_chk", sql`${table.amount} > 0`),
    check("payroll_entries_month_chk", sql`${table.month} ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'`),
  ]
);

// Receipts of a reimbursement (PDF, JPEG or PNG), like request attachments.
export const payroll_entry_receipts = pgTable(
  "payroll_entry_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    entry_id: uuid("entry_id")
      .notNull()
      .references(() => payroll_entries.id, { onDelete: "cascade" }),
    file_name: varchar("file_name", { length: 150 }).notNull(),
    content_type: varchar("content_type", { length: 50 }).notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    uploaded_by_user_id: uuid("uploaded_by_user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("payroll_entry_receipts_entry_idx").on(table.entry_id, table.created_at),
    check("payroll_entry_receipts_size_chk", sql`${table.size} > 0 AND ${table.size} <= 5242880`),
  ]
);

// A loan, optionally paid with its month's salary, taken back in instalments from the next month
// (`loanSchedule` in shared). `closed_from`: no instalments from that month on.
export const payroll_loans = pgTable(
  "payroll_loans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    employee_id: uuid("employee_id")
      .notNull()
      .references(() => employees.id),
    name: varchar("name", { length: 60 }).notNull(),
    amount: numeric("amount", { precision: 13, scale: 3 }).notNull(),
    loan_month: varchar("loan_month", { length: 7 }).notNull(),
    instalments: smallint("instalments").notNull(),
    instalment_amount: numeric("instalment_amount", { precision: 13, scale: 3 }).notNull(),
    pay_with_salary: boolean("pay_with_salary").notNull().default(false),
    closed_from: varchar("closed_from", { length: 7 }),
    note: varchar("note", { length: 300 }),
    created_by_user_id: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("payroll_loans_org_idx").on(table.organization_id, table.employee_id),
    index("payroll_loans_employee_idx").on(table.employee_id),
    check("payroll_loans_amount_chk", sql`${table.amount} > 0 AND ${table.instalment_amount} > 0`),
    check("payroll_loans_instalments_chk", sql`${table.instalments} BETWEEN 1 AND 120`),
    check("payroll_loans_month_chk", sql`${table.loan_month} ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'`),
  ]
);

// A month in which a loan takes no instalment; the rest move one month later.
export const payroll_loan_skips = pgTable(
  "payroll_loan_skips",
  {
    loan_id: uuid("loan_id")
      .notNull()
      .references(() => payroll_loans.id, { onDelete: "cascade" }),
    month: varchar("month", { length: 7 }).notNull(),
    organization_id: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    created_by_user_id: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.loan_id, table.month] })]
);

export type PayrollLoanRow = typeof payroll_loans.$inferSelect;
