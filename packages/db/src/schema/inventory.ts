import {
  pgTable,
  uuid,
  varchar,
  text,
  date,
  integer,
  numeric,
  boolean,
  timestamp,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { bytea } from "./columns";
import { organizations, branches } from "./organizations";
import { members } from "./members";
import { users } from "./auth";
import { invoiceKindEnum, invoiceStatusEnum, stockMovementKindEnum } from "./enums-gym";
import { discounts, member_subscriptions, payment_methods } from "./gym";

// BioTrack Gym (phase 2): shop and stock (POS), invoices and payments.
// Every table carries organization_id, so `db:rls` gives it the same tenant policy as the rest.

const money = (name: string) => numeric(name, { precision: 12, scale: 2 });
const qty = (name: string) => numeric(name, { precision: 12, scale: 3 });
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();
const org = () =>
  uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" });

export const product_categories = pgTable(
  "product_categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    name: varchar("name", { length: 100 }).notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [uniqueIndex("product_categories_org_name_idx").on(t.organization_id, t.name)]
);

export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    name: varchar("name", { length: 150 }).notNull(),
    contact_name: varchar("contact_name", { length: 100 }),
    phone: varchar("phone", { length: 40 }),
    email: varchar("email", { length: 200 }),
    address: text("address"),
    tax_number: varchar("tax_number", { length: 50 }),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [uniqueIndex("suppliers_org_name_idx").on(t.organization_id, t.name)]
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    category_id: uuid("category_id").references(() => product_categories.id, { onDelete: "set null" }),
    sku: varchar("sku", { length: 50 }).notNull(),
    barcode: varchar("barcode", { length: 64 }),
    name: varchar("name", { length: 150 }).notNull(),
    unit: varchar("unit", { length: 20 }).default("pcs").notNull(),
    sale_price: money("sale_price").notNull(),
    cost_price: money("cost_price").default("0").notNull(),
    // Percent, e.g. 5.00.
    tax_rate: numeric("tax_rate", { precision: 5, scale: 2 }).default("0").notNull(),
    // Off: a service or anything not counted (no stock movements).
    track_stock: boolean("track_stock").default(true).notNull(),
    reorder_level: qty("reorder_level"),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    uniqueIndex("products_org_sku_idx").on(t.organization_id, t.sku),
    uniqueIndex("products_org_barcode_idx").on(t.organization_id, t.barcode).where(sql`${t.barcode} IS NOT NULL`),
    check("products_prices_chk", sql`${t.sale_price} >= 0 AND ${t.cost_price} >= 0`),
    check("products_tax_rate_chk", sql`${t.tax_rate} >= 0 AND ${t.tax_rate} <= 100`),
  ]
);

/**
 * One PNG or JPEG picture per product, kept apart so product rows stay small. The picture is either
 * here as bytes (`data`) or in Cloudinary (`cloud_url` and `cloud_public_id`), never both.
 */
export const product_images = pgTable(
  "product_images",
  {
    product_id: uuid("product_id")
      .primaryKey()
      .references(() => products.id, { onDelete: "cascade" }),
    organization_id: org(),
    content_type: varchar("content_type", { length: 20 }).notNull(),
    data: bytea("data"),
    cloud_public_id: varchar("cloud_public_id", { length: 200 }),
    cloud_url: text("cloud_url"),
    updated_at: updatedAt(),
  },
  (t) => [
    check(
      "product_images_where_chk",
      sql`(${t.data} IS NOT NULL AND ${t.cloud_url} IS NULL AND ${t.cloud_public_id} IS NULL) OR (${t.data} IS NULL AND ${t.cloud_url} IS NOT NULL AND ${t.cloud_public_id} IS NOT NULL)`
    ),
  ]
);

/**
 * A sale (to a member or a walk-in), a purchase from a supplier, or the opening stock of a
 * branch. Totals are stored as worked out when the invoice was posted.
 */
export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    kind: invoiceKindEnum("kind").notNull(),
    // Numbered per company and kind, e.g. INV-000123 (prefix from gym_settings).
    number: varchar("number", { length: 40 }).notNull(),
    status: invoiceStatusEnum("status").default("DRAFT").notNull(),
    invoice_date: date("invoice_date").notNull(),
    member_id: uuid("member_id").references(() => members.id, { onDelete: "restrict" }),
    supplier_id: uuid("supplier_id").references(() => suppliers.id, { onDelete: "restrict" }),
    // The supplier's own bill number (purchases).
    supplier_ref: varchar("supplier_ref", { length: 60 }),
    subtotal: money("subtotal").default("0").notNull(),
    discount_id: uuid("discount_id").references(() => discounts.id, { onDelete: "set null" }),
    discount_amount: money("discount_amount").default("0").notNull(),
    tax_amount: money("tax_amount").default("0").notNull(),
    total: money("total").default("0").notNull(),
    notes: text("notes"),
    created_by_user_id: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    posted_at: timestamp("posted_at", { withTimezone: true }),
    voided_at: timestamp("voided_at", { withTimezone: true }),
    void_reason: varchar("void_reason", { length: 300 }),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [
    uniqueIndex("invoices_org_kind_number_idx").on(t.organization_id, t.kind, t.number),
    index("invoices_org_date_idx").on(t.organization_id, t.invoice_date),
    check("invoices_party_chk", sql`
      (${t.kind} = 'SALE' AND ${t.supplier_id} IS NULL)
      OR (${t.kind} = 'PURCHASE' AND ${t.member_id} IS NULL AND ${t.supplier_id} IS NOT NULL)
      OR (${t.kind} = 'OPENING_STOCK' AND ${t.member_id} IS NULL AND ${t.supplier_id} IS NULL)`),
    check(
      "invoices_amounts_chk",
      sql`${t.subtotal} >= 0 AND ${t.discount_amount} >= 0 AND ${t.tax_amount} >= 0 AND ${t.total} >= 0`
    ),
    check("invoices_void_chk", sql`(${t.status} = 'VOID') = (${t.voided_at} IS NOT NULL)`),
  ]
);

export const invoice_lines = pgTable(
  "invoice_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    invoice_id: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    line_no: integer("line_no").notNull(),
    // Null: a free-text line (a service with no product).
    product_id: uuid("product_id").references(() => products.id, { onDelete: "restrict" }),
    description: varchar("description", { length: 200 }).notNull(),
    quantity: qty("quantity").notNull(),
    unit_price: money("unit_price").notNull(),
    discount_amount: money("discount_amount").default("0").notNull(),
    tax_rate: numeric("tax_rate", { precision: 5, scale: 2 }).default("0").notNull(),
    tax_amount: money("tax_amount").default("0").notNull(),
    line_total: money("line_total").notNull(),
  },
  (t) => [
    uniqueIndex("invoice_lines_invoice_no_idx").on(t.invoice_id, t.line_no),
    check("invoice_lines_quantity_chk", sql`${t.quantity} > 0`),
    check(
      "invoice_lines_amounts_chk",
      sql`${t.unit_price} >= 0 AND ${t.discount_amount} >= 0 AND ${t.tax_amount} >= 0 AND ${t.line_total} >= 0`
    ),
  ]
);

/**
 * Every change of stock, per product and branch: + in, - out. Stock on hand is the sum.
 * Posting an invoice writes one row per product line; voiding writes the opposite row.
 */
export const stock_movements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    product_id: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    kind: stockMovementKindEnum("kind").notNull(),
    quantity: qty("quantity").notNull(),
    unit_cost: money("unit_cost"),
    invoice_line_id: uuid("invoice_line_id").references(() => invoice_lines.id, { onDelete: "restrict" }),
    moved_at: timestamp("moved_at", { withTimezone: true }).defaultNow().notNull(),
    notes: varchar("notes", { length: 300 }),
    user_id: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    created_at: createdAt(),
  },
  (t) => [
    index("stock_movements_org_product_idx").on(t.organization_id, t.product_id, t.branch_id),
    check("stock_movements_quantity_chk", sql`${t.quantity} <> 0`),
    check("stock_movements_line_chk", sql`${t.kind} = 'ADJUSTMENT' OR ${t.invoice_line_id} IS NOT NULL`),
  ]
);

/**
 * Money received: for a subscription, an invoice, or neither (other income). A mistake is
 * voided, never deleted, so the cash book stays whole.
 */
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organization_id: org(),
    branch_id: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    member_id: uuid("member_id").references(() => members.id, { onDelete: "restrict" }),
    subscription_id: uuid("subscription_id").references(() => member_subscriptions.id, { onDelete: "restrict" }),
    invoice_id: uuid("invoice_id").references(() => invoices.id, { onDelete: "restrict" }),
    payment_method_id: uuid("payment_method_id")
      .notNull()
      .references(() => payment_methods.id, { onDelete: "restrict" }),
    amount: money("amount").notNull(),
    paid_at: timestamp("paid_at", { withTimezone: true }).defaultNow().notNull(),
    // Card slip, transfer or cheque number.
    reference: varchar("reference", { length: 100 }),
    notes: varchar("notes", { length: 300 }),
    received_by_user_id: uuid("received_by_user_id").references(() => users.id, { onDelete: "set null" }),
    voided_at: timestamp("voided_at", { withTimezone: true }),
    void_reason: varchar("void_reason", { length: 300 }),
    created_at: createdAt(),
  },
  (t) => [
    index("payments_org_paid_idx").on(t.organization_id, t.paid_at),
    index("payments_subscription_idx").on(t.subscription_id),
    index("payments_invoice_idx").on(t.invoice_id),
    check("payments_amount_chk", sql`${t.amount} > 0`),
    check("payments_target_chk", sql`${t.subscription_id} IS NULL OR ${t.invoice_id} IS NULL`),
    check("payments_void_chk", sql`${t.voided_at} IS NULL OR ${t.void_reason} IS NOT NULL`),
  ]
);

export type ProductCategory = typeof product_categories.$inferSelect;
export type Supplier = typeof suppliers.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type InvoiceLine = typeof invoice_lines.$inferSelect;
export type StockMovement = typeof stock_movements.$inferSelect;
export type Payment = typeof payments.$inferSelect;
