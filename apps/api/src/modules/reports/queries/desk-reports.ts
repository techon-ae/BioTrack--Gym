import { and, eq, invoices, member_subscriptions, members, payments, sql } from "@biometric/db";
import { branchWhere, memberWhere } from "../../../common/scope/scope-filter";
import { fullName, peopleConditions, type ReportContext, type ReportQuery } from "../report-sql";
import { inRange, localDay, paidFor, shopCustomerWhere } from "./account-reports";

const S = member_subscriptions;
const I = invoices;
const M = members;

/**
 * Money received per day, payment method and cashier (voided payments are left out). The day is the
 * company's calendar day of the payment.
 */
export function collections(ctx: ReportContext): ReportQuery {
  const day = localDay(ctx, payments.paid_at);
  return {
    inner: sql`SELECT
        ${day}::text AS "date", pm.name AS "method",
        COALESCE(u.email, u.username, '') AS "received_by", b.name AS "branch",
        count(*)::int AS "payments", SUM(${payments.amount})::float8 AS "amount"
      FROM ${payments}
      JOIN payment_methods pm ON pm.id = ${payments.payment_method_id}
      JOIN branches b ON b.id = ${payments.branch_id}
      LEFT JOIN users u ON u.id = ${payments.received_by_user_id}
      LEFT JOIN ${M} ON ${M.id} = ${payments.member_id}
      WHERE ${and(
        eq(payments.organization_id, ctx.organizationId),
        sql`${payments.voided_at} IS NULL`,
        inRange(ctx, day),
        branchWhere(ctx.scope, payments.branch_id),
        ctx.filters.branchId ? eq(payments.branch_id, ctx.filters.branchId) : undefined,
        shopCustomerWhere(ctx.scope)
      )}
      GROUP BY 1, 2, 3, 4`,
    order: sql.raw(`r."date" DESC, r."method", r."received_by"`),
  };
}

/**
 * Everything members still owe as of the last date: memberships and shop sales with money left, oldest
 * promise first. "Days overdue" counts from the promised day (memberships only).
 */
export function outstandingDues(ctx: ReportContext): ReportQuery {
  const org = ctx.organizationId;
  const owedSub = sql`(${S.total_amount} - ${paidFor("subscription_id", S.id)})`;
  const owedInv = sql`(${I.total} - ${paidFor("invoice_id", I.id)})`;
  return {
    inner: sql`SELECT * FROM (
        SELECT 'Membership' AS "type", ${S.invoice_number} AS "number", ${M.member_code} AS "code", ${fullName} AS "member",
          COALESCE(${M.mobile}, ${M.phone}, '') AS "mobile", b.name AS "branch",
          ${localDay(ctx, S.created_at)}::text AS "sold",
          ${S.total_amount}::float8 AS "total", (${paidFor("subscription_id", S.id)})::float8 AS "paid", (${owedSub})::float8 AS "balance",
          COALESCE(${S.next_due_date}::text, '') AS "due",
          (CASE WHEN ${S.next_due_date} < ${ctx.to}::date THEN ${ctx.to}::date - ${S.next_due_date} ELSE 0 END)::int AS "days_overdue"
        FROM ${S} JOIN ${M} ON ${M.id} = ${S.member_id} JOIN branches b ON b.id = ${S.branch_id}
        WHERE ${and(
          eq(S.organization_id, org),
          sql`${S.status} <> 'CANCELLED'`,
          sql`${owedSub} > 0`,
          memberWhere(ctx.scope),
          branchWhere(ctx.scope, S.branch_id),
          ctx.filters.branchId ? eq(S.branch_id, ctx.filters.branchId) : undefined,
          ...peopleConditions(ctx)
        )}
        UNION ALL
        SELECT 'Shop sale', ${I.number}, ${M.member_code}, ${fullName}, COALESCE(${M.mobile}, ${M.phone}, ''), b.name,
          ${I.invoice_date}::text, ${I.total}::float8, (${paidFor("invoice_id", I.id)})::float8, (${owedInv})::float8, '', 0
        FROM ${I} JOIN ${M} ON ${M.id} = ${I.member_id} JOIN branches b ON b.id = ${I.branch_id}
        WHERE ${and(
          eq(I.organization_id, org),
          sql`${I.kind} = 'SALE' AND ${I.status} <> 'VOID'`,
          sql`${owedInv} > 0`,
          memberWhere(ctx.scope),
          branchWhere(ctx.scope, I.branch_id),
          ctx.filters.branchId ? eq(I.branch_id, ctx.filters.branchId) : undefined,
          ...peopleConditions(ctx)
        )}
      ) u`,
    order: sql.raw(`r."days_overdue" DESC, r."balance" DESC, r."member"`),
  };
}

/** Every member with the plan they are on and what they owe in total. Cancelled memberships are not counted. */
export function memberList(ctx: ReportContext): ReportQuery {
  return {
    inner: sql`SELECT
        ${M.member_code} AS "code", ${fullName} AS "member", COALESCE(${M.mobile}, ${M.phone}, '') AS "mobile",
        COALESCE(${M.email}, '') AS "email", b.name AS "branch",
        initcap(lower(${M.status}::text)) AS "status",
        COALESCE(${M.join_date}::text, '') AS "joined",
        COALESCE(cur.plan_name, '') AS "plan", COALESCE(cur.end_date::text, '') AS "plan_ends",
        COALESCE(owed.amount, 0)::float8 AS "balance"
      FROM ${M}
      JOIN branches b ON b.id = ${M.branch_id}
      LEFT JOIN LATERAL (
        SELECT s.plan_name, s.end_date FROM member_subscriptions s
        WHERE s.member_id = ${M.id} AND s.status <> 'CANCELLED'
        ORDER BY s.end_date DESC, s.created_at DESC LIMIT 1
      ) cur ON true
      LEFT JOIN LATERAL (
        SELECT SUM(s.total_amount - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.subscription_id = s.id AND p.voided_at IS NULL), 0)) AS amount
        FROM member_subscriptions s WHERE s.member_id = ${M.id} AND s.status <> 'CANCELLED'
      ) owed ON true
      WHERE ${and(
        eq(M.organization_id, ctx.organizationId),
        memberWhere(ctx.scope),
        branchWhere(ctx.scope, M.branch_id),
        ctx.filters.branchId ? eq(M.branch_id, ctx.filters.branchId) : undefined,
        ctx.filters.departmentId ? eq(M.department_id, ctx.filters.departmentId) : undefined,
        ...peopleConditions(ctx)
      )}`,
    order: sql.raw(`r."code"`),
  };
}

/**
 * Members with a running membership on the last date who have not been in for 7 days or more (or never
 * since it started), longest away first. A visit is any matched check-in on the member's branch day.
 */
export function absentMembers(ctx: ReportContext): ReportQuery {
  return {
    inner: sql`SELECT * FROM (
        SELECT ${M.member_code} AS "code", ${fullName} AS "member", COALESCE(${M.mobile}, ${M.phone}, '') AS "mobile",
          b.name AS "branch", ${S.plan_name} AS "plan", ${S.end_date}::text AS "plan_ends",
          COALESCE(v.last_visit::text, '') AS "last_visit",
          (${ctx.to}::date - COALESCE(v.last_visit, ${S.start_date}))::int AS "days_absent"
        FROM ${S}
        JOIN ${M} ON ${M.id} = ${S.member_id}
        JOIN branches b ON b.id = ${M.branch_id}
        LEFT JOIN LATERAL (
          SELECT max((pu.punched_at AT TIME ZONE ${sql`COALESCE(b.timezone, 'UTC')`})::date) AS last_visit
          FROM punches pu WHERE pu.member_id = ${M.id}
        ) v ON true
        WHERE ${and(
          eq(S.organization_id, ctx.organizationId),
          sql`${S.status} = 'ACTIVE' AND ${S.start_date} <= ${ctx.to}::date AND ${S.end_date} >= ${ctx.to}::date`,
          sql`${M.status} = 'ACTIVE'`,
          memberWhere(ctx.scope),
          branchWhere(ctx.scope, M.branch_id),
          ctx.filters.branchId ? eq(M.branch_id, ctx.filters.branchId) : undefined,
          ...peopleConditions(ctx)
        )}
      ) a WHERE a."days_absent" >= 7`,
    order: sql.raw(`r."days_absent" DESC, r."member"`),
  };
}
