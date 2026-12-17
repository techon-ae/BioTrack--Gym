import { and, branches, eq, invoices, member_subscriptions, members, payments, punches, sql } from "@biometric/db";
import type { ResolvedScope } from "@biometric/shared";
import { branchWhere, memberWhere } from "../../../common/scope/scope-filter";
import { fullName, peopleConditions, type ReportContext, type ReportQuery, type Sql } from "../report-sql";

const S = member_subscriptions;
const I = invoices;
const M = members;

/** The company's own time zone: a membership sale or a payment belongs to the gym's calendar day. */
export const orgZone = (ctx: ReportContext): Sql =>
  sql`(SELECT o.default_timezone FROM organizations o WHERE o.id = ${ctx.organizationId}::uuid)`;

/** Local calendar date, in the company's time zone, of a moment. */
export const localDay = (ctx: ReportContext, column: Parameters<typeof eq>[0]): Sql =>
  sql`((${column} AT TIME ZONE ${orgZone(ctx)})::date)`;

export const inRange = (ctx: ReportContext, day: Sql): Sql => sql`${day} BETWEEN ${ctx.from}::date AND ${ctx.to}::date`;

/** Money received for a membership or a sale (voided payments do not count). */
export const paidFor = (target: "subscription_id" | "invoice_id", id: Parameters<typeof eq>[0]): Sql =>
  sql`COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.${sql.raw(target)} = ${id} AND p.voided_at IS NULL), 0)`;

/** Sales to walk-ins have no member: only people allowed to see every customer or a whole branch see them. */
export function shopCustomerWhere(scope: ResolvedScope): Sql | undefined {
  const by = scope.members.by;
  return by === "ALL" || by === "BRANCH" ? undefined : memberWhere(scope);
}

const like = (text: string) => `%${text.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Invoice number, customer name or code contains the text. */
function billingSearch(search: string | undefined, number: Parameters<typeof eq>[0]): Sql | undefined {
  if (!search?.trim()) return undefined;
  const pattern = like(search);
  return sql`(${number} ILIKE ${pattern} OR ${fullName} ILIKE ${pattern} OR ${M.member_code} ILIKE ${pattern})`;
}

/**
 * One line per day of the range: what was sold, bought and received, and how many people came.
 * Memberships and payments count on the company's calendar day.
 */
export function daily(ctx: ReportContext): ReportQuery {
  const org = ctx.organizationId;
  const branchId = ctx.filters.branchId;
  const subDay = localDay(ctx, S.created_at);
  const payDay = localDay(ctx, payments.paid_at);
  const punchDay = localDay(ctx, punches.punched_at);
  return {
    inner: sql`WITH days AS (
        SELECT d::date AS day FROM generate_series(${ctx.from}::date, ${ctx.to}::date, interval '1 day') d
      ), subs AS (
        SELECT ${subDay} AS day, count(*)::int AS n, SUM(${S.total_amount}) AS amount
        FROM ${S} JOIN ${M} ON ${M.id} = ${S.member_id}
        WHERE ${and(
          eq(S.organization_id, org),
          sql`${S.status} <> 'CANCELLED'`,
          inRange(ctx, subDay),
          memberWhere(ctx.scope),
          branchWhere(ctx.scope, S.branch_id),
          branchId ? eq(S.branch_id, branchId) : undefined
        )}
        GROUP BY 1
      ), shop AS (
        SELECT ${I.invoice_date} AS day,
          SUM(${I.total}) FILTER (WHERE ${I.kind} = 'SALE') AS sales,
          SUM(${I.total}) FILTER (WHERE ${I.kind} = 'PURCHASE') AS purchases
        FROM ${I} LEFT JOIN ${M} ON ${M.id} = ${I.member_id}
        WHERE ${and(
          eq(I.organization_id, org),
          sql`${I.status} = 'POSTED' AND ${I.kind} IN ('SALE', 'PURCHASE')`,
          inRange(ctx, sql`${I.invoice_date}`),
          branchWhere(ctx.scope, I.branch_id),
          shopCustomerWhere(ctx.scope),
          branchId ? eq(I.branch_id, branchId) : undefined
        )}
        GROUP BY 1
      ), money_in AS (
        SELECT ${payDay} AS day, SUM(${payments.amount}) AS amount
        FROM ${payments}
        WHERE ${and(
          eq(payments.organization_id, org),
          sql`${payments.voided_at} IS NULL`,
          inRange(ctx, payDay),
          branchWhere(ctx.scope, payments.branch_id),
          branchId ? eq(payments.branch_id, branchId) : undefined
        )}
        GROUP BY 1
      ), visits AS (
        SELECT ${punchDay} AS day, count(DISTINCT ${punches.member_id})::int AS n
        FROM ${punches} JOIN ${M} ON ${M.id} = ${punches.member_id}
        WHERE ${and(
          eq(punches.organization_id, org),
          sql`${punches.punched_at} >= (${ctx.from}::date - 1)::timestamptz`,
          sql`${punches.punched_at} < (${ctx.to}::date + 2)::timestamptz`,
          inRange(ctx, punchDay),
          memberWhere(ctx.scope),
          branchId ? eq(M.branch_id, branchId) : undefined
        )}
        GROUP BY 1
      )
      SELECT days.day::text AS "date",
        COALESCE(subs.n, 0)::int AS "memberships",
        COALESCE(subs.amount, 0)::float8 AS "membership_sales",
        COALESCE(shop.sales, 0)::float8 AS "shop_sales",
        (COALESCE(subs.amount, 0) + COALESCE(shop.sales, 0))::float8 AS "total_sales",
        COALESCE(shop.purchases, 0)::float8 AS "purchases",
        COALESCE(money_in.amount, 0)::float8 AS "received",
        COALESCE(visits.n, 0)::int AS "check_ins"
      FROM days
      LEFT JOIN subs ON subs.day = days.day
      LEFT JOIN shop ON shop.day = days.day
      LEFT JOIN money_in ON money_in.day = days.day
      LEFT JOIN visits ON visits.day = days.day`,
    order: sql.raw(`r."date" DESC`),
  };
}

/**
 * Every bill in the dates: memberships sold and shop sales, with what was paid and what is still
 * owed. A cancelled one shows as Cancelled and owes nothing.
 */
export function billing(ctx: ReportContext): ReportQuery {
  const org = ctx.organizationId;
  const branchId = ctx.filters.branchId;
  const subPaid = paidFor("subscription_id", S.id);
  const salePaid = paidFor("invoice_id", I.id);
  const subDay = localDay(ctx, S.created_at);
  return {
    inner: sql`SELECT ${subDay}::text AS "date", ${S.invoice_number} AS "number", 'Membership' AS "type",
        ${fullName} AS "customer", ${M.member_code} AS "code", ${branches.name} AS "branch",
        ${S.total_amount}::float8 AS "total", ${subPaid}::float8 AS "paid",
        (CASE WHEN ${S.status} = 'CANCELLED' THEN 0 ELSE GREATEST(${S.total_amount} - ${subPaid}, 0) END)::float8 AS "balance",
        (CASE WHEN ${S.status} = 'CANCELLED' THEN 'Cancelled' WHEN ${subPaid} >= ${S.total_amount} THEN 'Paid'
          WHEN ${subPaid} > 0 THEN 'Partly paid' ELSE 'Unpaid' END) AS "status",
        ${S.created_at} AS "_at", ${S.id}::text AS "_id"
      FROM ${S}
      JOIN ${M} ON ${M.id} = ${S.member_id}
      JOIN ${branches} ON ${branches.id} = ${S.branch_id}
      WHERE ${and(
        eq(S.organization_id, org),
        inRange(ctx, subDay),
        memberWhere(ctx.scope),
        branchWhere(ctx.scope, S.branch_id),
        branchId ? eq(S.branch_id, branchId) : undefined,
        billingSearch(ctx.filters.search, S.invoice_number)
      )}
      UNION ALL
      SELECT ${I.invoice_date}::text, ${I.number}, 'Shop',
        CASE WHEN ${I.member_id} IS NULL THEN 'Walk-in' ELSE ${fullName} END, ${M.member_code}, ${branches.name},
        ${I.total}::float8, ${salePaid}::float8,
        (CASE WHEN ${I.status} = 'VOID' THEN 0 ELSE GREATEST(${I.total} - ${salePaid}, 0) END)::float8,
        (CASE WHEN ${I.status} = 'VOID' THEN 'Cancelled' WHEN ${salePaid} >= ${I.total} THEN 'Paid'
          WHEN ${salePaid} > 0 THEN 'Partly paid' ELSE 'Unpaid' END),
        ${I.created_at}, ${I.id}::text
      FROM ${I}
      JOIN ${branches} ON ${branches.id} = ${I.branch_id}
      LEFT JOIN ${M} ON ${M.id} = ${I.member_id}
      WHERE ${and(
        eq(I.organization_id, org),
        sql`${I.kind} = 'SALE' AND ${I.status} <> 'DRAFT'`,
        inRange(ctx, sql`${I.invoice_date}`),
        branchWhere(ctx.scope, I.branch_id),
        shopCustomerWhere(ctx.scope),
        branchId ? eq(I.branch_id, branchId) : undefined,
        billingSearch(ctx.filters.search, I.number)
      )}`,
    order: sql.raw(`r."date" DESC, r."_at" DESC, r."_id" DESC`),
  };
}

/**
 * Per person: what was billed in the dates (memberships and shop sales that were not cancelled),
 * what they paid towards it, and what they still owe. The biggest balance comes first.
 */
export function personBalance(ctx: ReportContext): ReportQuery {
  const org = ctx.organizationId;
  const branchId = ctx.filters.branchId;
  const subDay = localDay(ctx, S.created_at);
  return {
    inner: sql`WITH docs AS (
        SELECT ${S.member_id} AS member_id, 'M' AS kind, ${S.total_amount} AS total, ${paidFor("subscription_id", S.id)} AS paid
        FROM ${S}
        WHERE ${and(
          eq(S.organization_id, org),
          sql`${S.status} <> 'CANCELLED'`,
          inRange(ctx, subDay),
          branchWhere(ctx.scope, S.branch_id),
          branchId ? eq(S.branch_id, branchId) : undefined
        )}
        UNION ALL
        SELECT ${I.member_id}, 'S', ${I.total}, ${paidFor("invoice_id", I.id)}
        FROM ${I}
        WHERE ${and(
          eq(I.organization_id, org),
          sql`${I.kind} = 'SALE' AND ${I.status} = 'POSTED' AND ${I.member_id} IS NOT NULL`,
          inRange(ctx, sql`${I.invoice_date}`),
          branchWhere(ctx.scope, I.branch_id),
          branchId ? eq(I.branch_id, branchId) : undefined
        )}
      )
      SELECT ${M.member_code} AS "code", ${fullName} AS "member", ${branches.name} AS "branch",
        COUNT(*)::int AS "bills",
        SUM(CASE WHEN d.kind = 'M' THEN d.total ELSE 0 END)::float8 AS "memberships",
        SUM(CASE WHEN d.kind = 'S' THEN d.total ELSE 0 END)::float8 AS "shop",
        SUM(d.total)::float8 AS "billed",
        SUM(LEAST(d.paid, d.total))::float8 AS "paid",
        SUM(GREATEST(d.total - d.paid, 0))::float8 AS "balance",
        ${M.id} AS "_id"
      FROM docs d
      JOIN ${M} ON ${M.id} = d.member_id
      LEFT JOIN ${branches} ON ${branches.id} = ${M.branch_id}
      WHERE ${and(
        eq(M.organization_id, org),
        memberWhere(ctx.scope),
        ctx.filters.departmentId ? eq(M.department_id, ctx.filters.departmentId) : undefined,
        ...peopleConditions(ctx)
      )}
      GROUP BY ${M.id}, ${M.member_code}, ${M.first_name}, ${M.last_name}, ${branches.name}`,
    order: sql.raw(`r."balance" DESC, r."member", r."code"`),
  };
}
