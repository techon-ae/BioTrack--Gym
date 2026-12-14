import { and, eq, invoice_lines, invoices, product_categories, products, sql } from "@biometric/db";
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
