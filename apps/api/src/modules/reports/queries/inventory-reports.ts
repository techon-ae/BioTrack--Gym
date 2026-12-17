import { and, branches, eq, invoice_lines, invoices, product_categories, products, sql } from "@biometric/db";
import { branchWhere } from "../../../common/scope/scope-filter";
import type { ReportContext, ReportQuery } from "../report-sql";

const L = invoice_lines;
const I = invoices;
const P = products;

/** Product name, SKU or barcode contains the text (LIKE wildcards escaped). */
function productSearch(search?: string) {
  const q = search?.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
  if (!q) return undefined;
  const like = `%${q}%`;
  return sql`(${P.name} ILIKE ${like} OR ${P.sku} ILIKE ${like} OR ${P.barcode} ILIKE ${like})`;
}

/**
 * Posted sales per product in the dates (the invoice date), best sellers first. Revenue is
 * after line discounts and before tax; total is what the customers paid for it.
 */
export function productSales(ctx: ReportContext): ReportQuery {
  return {
    inner: sql`SELECT
        ${P.name} AS "product", ${P.sku} AS "sku", ${product_categories.name} AS "category",
        SUM(${L.quantity})::float8 AS "sold",
        COUNT(DISTINCT ${I.id})::int AS "invoices",
        SUM(round(${L.quantity} * ${L.unit_price}, 2))::float8 AS "gross",
        SUM(${L.discount_amount})::float8 AS "discount",
        SUM(round(${L.quantity} * ${L.unit_price}, 2) - ${L.discount_amount})::float8 AS "revenue",
        SUM(${L.tax_amount})::float8 AS "tax",
        SUM(${L.line_total})::float8 AS "total"
      FROM ${L}
      JOIN ${I} ON ${I.id} = ${L.invoice_id}
      JOIN ${P} ON ${P.id} = ${L.product_id}
      LEFT JOIN ${product_categories} ON ${product_categories.id} = ${P.category_id}
      WHERE ${and(
        eq(I.organization_id, ctx.organizationId),
        sql`${I.kind} = 'SALE' AND ${I.status} = 'POSTED'`,
        sql`${I.invoice_date} BETWEEN ${ctx.from}::date AND ${ctx.to}::date`,
        branchWhere(ctx.scope, I.branch_id),
        ctx.filters.branchId ? eq(I.branch_id, ctx.filters.branchId) : undefined,
        productSearch(ctx.filters.search)
      )}
      GROUP BY ${P.id}, ${P.name}, ${P.sku}, ${product_categories.name}`,
    order: sql.raw(`r."sold" DESC, r."revenue" DESC, r."product"`),
  };
}

/** Name or code of the customer, or the invoice number, contains the text (LIKE wildcards escaped). */
function saleSearch(search?: string) {
  const q = search?.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
  if (!q) return undefined;
  const like = `%${q}%`;
  return sql`(${I.number} ILIKE ${like} OR m.first_name ILIKE ${like} OR m.last_name ILIKE ${like} OR m.member_code ILIKE ${like})`;
}

/** Every shop sale in the dates (invoice date), newest first. A cancelled sale shows as Cancelled and counts for nothing owed. */
export function sales(ctx: ReportContext): ReportQuery {
  const paid = sql`COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = ${I.id} AND p.voided_at IS NULL), 0)`;
  return {
    inner: sql`SELECT
        ${I.invoice_date}::text AS "date", ${I.number} AS "number",
        CASE WHEN ${I.member_id} IS NULL THEN 'Walk-in' ELSE concat_ws(' ', m.first_name, m.last_name) END AS "customer",
        b.name AS "branch",
        (SELECT count(*)::int FROM invoice_lines l WHERE l.invoice_id = ${I.id}) AS "items",
        ${I.subtotal}::float8 AS "subtotal", ${I.discount_amount}::float8 AS "discount", ${I.tax_amount}::float8 AS "tax",
        ${I.total}::float8 AS "total", ${paid}::float8 AS "paid",
        (CASE WHEN ${I.status} = 'VOID' THEN 0 ELSE GREATEST(${I.total} - ${paid}, 0) END)::float8 AS "balance",
        (CASE WHEN ${I.status} = 'VOID' THEN 'Cancelled' WHEN ${paid} >= ${I.total} THEN 'Paid' WHEN ${paid} > 0 THEN 'Partly paid' ELSE 'Unpaid' END) AS "status",
        ${I.created_at} AS "_at", ${I.id} AS "_id"
      FROM ${I}
      JOIN branches b ON b.id = ${I.branch_id}
      LEFT JOIN members m ON m.id = ${I.member_id}
      WHERE ${and(
        eq(I.organization_id, ctx.organizationId),
        sql`${I.kind} = 'SALE'`,
        sql`${I.invoice_date} BETWEEN ${ctx.from}::date AND ${ctx.to}::date`,
        branchWhere(ctx.scope, I.branch_id),
        ctx.filters.branchId ? eq(I.branch_id, ctx.filters.branchId) : undefined,
        saleSearch(ctx.filters.search)
      )}`,
    order: sql.raw(`r."date" DESC, r."_at" DESC, r."_id" DESC`),
  };
}

/** Sales whose line is the Single entry service (single-time entries), newest first. A cancelled one shows as Cancelled. */
export function dayPasses(ctx: ReportContext): ReportQuery {
  const q = ctx.filters.search?.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
  const like = q ? `%${q}%` : null;
  return {
    inner: sql`SELECT
        ${I.invoice_date}::text AS "date", ${I.number} AS "number",
        CASE WHEN ${I.member_id} IS NOT NULL THEN concat_ws(' ', m.first_name, m.last_name)
             ELSE COALESCE(NULLIF(regexp_replace(COALESCE(${I.notes}, ''), '^(Day pass|Single entry):? ?', ''), ''), 'Walk-in') END AS "customer",
        b.name AS "branch",
        COALESCE((SELECT string_agg(DISTINCT pm.name, ', ') FROM payments p JOIN payment_methods pm ON pm.id = p.payment_method_id WHERE p.invoice_id = ${I.id} AND p.voided_at IS NULL), '') AS "method",
        ${I.total}::float8 AS "fee",
        (CASE WHEN ${I.status} = 'VOID' THEN 'Cancelled' ELSE 'Paid' END) AS "status",
        COALESCE(u.email, u.username, '') AS "by",
        ${I.created_at} AS "_at", ${I.id} AS "_id"
      FROM ${I}
      JOIN branches b ON b.id = ${I.branch_id}
      LEFT JOIN members m ON m.id = ${I.member_id}
      LEFT JOIN users u ON u.id = ${I.created_by_user_id}
      WHERE ${and(
        eq(I.organization_id, ctx.organizationId),
        sql`${I.kind} = 'SALE'`,
        sql`EXISTS (SELECT 1 FROM invoice_lines l JOIN products pr ON pr.id = l.product_id WHERE l.invoice_id = ${I.id} AND pr.sku = 'DAY-PASS')`,
        sql`${I.invoice_date} BETWEEN ${ctx.from}::date AND ${ctx.to}::date`,
        branchWhere(ctx.scope, I.branch_id),
        ctx.filters.branchId ? eq(I.branch_id, ctx.filters.branchId) : undefined,
        like ? sql`(${I.number} ILIKE ${like} OR COALESCE(${I.notes}, '') ILIKE ${like} OR m.first_name ILIKE ${like} OR m.last_name ILIKE ${like})` : undefined
      )}`,
    order: sql.raw(`r."date" DESC, r."_at" DESC, r."_id" DESC`),
  };
}

/**
 * Stock on hand per product and branch (the sum of every stock movement), with its value at cost price.
 * Only products that are counted; a product with no movements at a branch shows 0.
 */
export function stockOnHand(ctx: ReportContext): ReportQuery {
  return {
    inner: sql`SELECT
        ${P.name} AS "product", ${P.sku} AS "sku", COALESCE(${product_categories.name}, '') AS "category", ${branches.name} AS "branch",
        COALESCE(sm.qty, 0)::float8 AS "on_hand", ${P.unit} AS "unit",
        ${P.cost_price}::float8 AS "cost",
        round(COALESCE(sm.qty, 0) * ${P.cost_price}, 2)::float8 AS "value",
        COALESCE(${P.reorder_level}, 0)::float8 AS "reorder_level",
        (CASE WHEN COALESCE(sm.qty, 0) <= 0 THEN 'Out of stock'
              WHEN ${P.reorder_level} IS NOT NULL AND COALESCE(sm.qty, 0) <= ${P.reorder_level} THEN 'Low' ELSE 'OK' END) AS "status"
      FROM ${P}
      CROSS JOIN ${branches}
      LEFT JOIN ${product_categories} ON ${product_categories.id} = ${P.category_id}
      LEFT JOIN LATERAL (
        SELECT SUM(m.quantity) AS qty FROM stock_movements m WHERE m.product_id = ${P.id} AND m.branch_id = ${branches.id}
      ) sm ON true
      WHERE ${and(
        eq(P.organization_id, ctx.organizationId),
        sql`${P.track_stock} AND ${P.is_active}`,
        and(eq(branches.organization_id, ctx.organizationId), eq(branches.is_active, true)),
        branchWhere(ctx.scope, branches.id),
        ctx.filters.branchId ? eq(branches.id, ctx.filters.branchId) : undefined,
        productSearch(ctx.filters.search)
      )}`,
    order: sql.raw(`r."product", r."branch"`),
  };
}
