import { and, branches, eq, member_subscriptions, members, sql } from "@biometric/db";
import { branchWhere, memberWhere } from "../../../common/scope/scope-filter";
import { fullName, peopleConditions, type ReportContext, type ReportQuery, type Sql } from "../report-sql";
import { inRange, localDay, orgZone, paidFor } from "./account-reports";

const S = member_subscriptions;
const M = members;

/** Today in the company's time zone. */
const today = (ctx: ReportContext): Sql => sql`((now() AT TIME ZONE ${orgZone(ctx)})::date)`;

/** The person's mobile number, else their phone. */
const mobile: Sql = sql`COALESCE(${M.mobile}, ${M.phone})`;

/** The trainer's name: the member linked to their login, else their email or username. */
const trainerName = (alias = "u"): Sql => sql`(
  SELECT COALESCE(NULLIF(TRIM(tm.first_name || ' ' || COALESCE(tm.last_name, '')), ''), ${sql.raw(alias)}.email, ${sql.raw(alias)}.username)
  FROM users ${sql.raw(alias)} LEFT JOIN members tm ON tm.id = ${sql.raw(alias)}.member_id WHERE ${sql.raw(alias)}.id = ${S.trainer_user_id}
)`;

/** Conditions every membership-level report shares: not cancelled, inside the viewer's reach, and the filter bar. */
function subConditions(ctx: ReportContext): Sql {
  return and(
    eq(S.organization_id, ctx.organizationId),
    sql`${S.status} <> 'CANCELLED'`,
    memberWhere(ctx.scope),
    branchWhere(ctx.scope, S.branch_id),
    ctx.filters.branchId ? eq(S.branch_id, ctx.filters.branchId) : undefined,
    ctx.filters.departmentId ? eq(M.department_id, ctx.filters.departmentId) : undefined,
    ...peopleConditions(ctx)
  )!;
}

/** What the membership is today, for a status column. */
const statusToday = (ctx: ReportContext): Sql => sql`(CASE
  WHEN ${S.status} = 'STOPPED' THEN 'Stopped'
  WHEN ${S.end_date} < ${today(ctx)} THEN 'Expired'
  WHEN ${S.start_date} > ${today(ctx)} THEN 'Not started'
  ELSE 'Active' END)`;

const subJoins = sql`FROM ${S}
  JOIN ${M} ON ${M.id} = ${S.member_id}
  JOIN ${branches} ON ${branches.id} = ${S.branch_id}`;

/** A membership's money columns. */
const money = (): { paid: Sql; balance: Sql } => {
  const paid = paidFor("subscription_id", S.id);
  return { paid, balance: sql`GREATEST(${S.total_amount} - ${paid}, 0)` };
};

/** Memberships that run at some point in the dates (stopped ones are marked). Ending soonest first. */
export function activeSubscriptions(ctx: ReportContext): ReportQuery {
  const { paid, balance } = money();
  return {
    inner: sql`SELECT ${M.member_code} AS "code", ${fullName} AS "member", ${mobile} AS "mobile",
        ${S.plan_name} AS "plan", ${S.start_date}::text AS "start", ${S.end_date}::text AS "end",
        GREATEST(${S.end_date} - ${today(ctx)}, 0)::int AS "days_left", ${statusToday(ctx)} AS "status",
        ${S.total_amount}::float8 AS "total", ${paid}::float8 AS "paid", ${balance}::float8 AS "balance",
        COALESCE(${trainerName()}, '') AS "trainer", ${branches.name} AS "branch", ${S.id}::text AS "_id"
      ${subJoins}
      WHERE ${and(subConditions(ctx), sql`${S.start_date} <= ${ctx.to}::date AND ${S.end_date} >= ${ctx.from}::date`)}`,
    order: sql.raw(`r."end", r."member", r."_id"`),
  };
}

/** Memberships sold in the dates (the gym's calendar day), marked as a new client's first or a renewal. */
export function newSubscriptions(ctx: ReportContext): ReportQuery {
  const { paid, balance } = money();
  const day = localDay(ctx, S.created_at);
  return {
    inner: sql`SELECT ${day}::text AS "date", ${S.invoice_number} AS "number", ${M.member_code} AS "code",
        ${fullName} AS "member", ${mobile} AS "mobile", ${S.plan_name} AS "plan",
        (CASE WHEN EXISTS (SELECT 1 FROM ${S} x WHERE x.member_id = ${S.member_id} AND x.status <> 'CANCELLED'
            AND (x.created_at, x.invoice_number) < (${S.created_at}, ${S.invoice_number})) THEN 'Renewal' ELSE 'New client' END) AS "client_type",
        ${S.start_date}::text AS "start", ${S.end_date}::text AS "end",
        ${S.total_amount}::float8 AS "total", ${paid}::float8 AS "paid", ${balance}::float8 AS "balance",
        COALESCE(${trainerName()}, '') AS "trainer", ${branches.name} AS "branch",
        ${S.created_at} AS "_at", ${S.id}::text AS "_id"
      ${subJoins}
      WHERE ${and(subConditions(ctx), inRange(ctx, day))}`,
    order: sql.raw(`r."date" DESC, r."_at" DESC, r."_id" DESC`),
  };
}

/** Memberships that ended in the dates (and before today), with whether the member renewed. Most recent first. */
export function expiredSubscriptions(ctx: ReportContext): ReportQuery {
  const { balance } = money();
  return {
    inner: sql`SELECT ${M.member_code} AS "code", ${fullName} AS "member", ${mobile} AS "mobile",
        ${S.plan_name} AS "plan", ${S.start_date}::text AS "start", ${S.end_date}::text AS "end",
        (${today(ctx)} - ${S.end_date})::int AS "days_since",
        (CASE WHEN EXISTS (SELECT 1 FROM ${S} x WHERE x.member_id = ${S.member_id} AND x.status <> 'CANCELLED'
            AND x.id <> ${S.id} AND x.end_date > ${S.end_date}) THEN 'Yes' ELSE 'No' END) AS "renewed",
        ${S.total_amount}::float8 AS "total", ${balance}::float8 AS "balance",
        ${branches.name} AS "branch", ${S.id}::text AS "_id"
      ${subJoins}
      WHERE ${and(subConditions(ctx), sql`${S.end_date} BETWEEN ${ctx.from}::date AND ${ctx.to}::date AND ${S.end_date} < ${today(ctx)}`)}`,
    order: sql.raw(`r."end" DESC, r."member", r."_id"`),
  };
}

/**
 * One row per person who bought a membership in the dates, with their first-ever sale day, to tell
 * new clients from renewing ones. `who`: new = first sale inside the dates, old = first sale before.
 */
function clientsWhoBought(ctx: ReportContext, who: "new" | "old" | "both"): ReportQuery {
  const org = ctx.organizationId;
  const day = localDay(ctx, S.created_at);
  const memberFilters = and(
    eq(M.organization_id, org),
    memberWhere(ctx.scope),
    ctx.filters.branchId ? eq(M.branch_id, ctx.filters.branchId) : undefined,
    ctx.filters.departmentId ? eq(M.department_id, ctx.filters.departmentId) : undefined,
    ...peopleConditions(ctx)
  );
  const kind = who === "new" ? sql`b.first_day >= ${ctx.from}::date` : who === "old" ? sql`b.first_day < ${ctx.from}::date` : sql`true`;
  return {
    inner: sql`WITH firsts AS (
        SELECT x.member_id, MIN(${localDay(ctx, sql.raw("x.created_at") as never)}) AS first_day
        FROM ${S} x WHERE x.organization_id = ${org}::uuid AND x.status <> 'CANCELLED' GROUP BY x.member_id
      ), bought AS (
        SELECT ${S.member_id} AS member_id, count(*)::int AS n, SUM(${S.total_amount}) AS total,
          SUM(${paidFor("subscription_id", S.id)}) AS paid, MAX(${day}) AS last_day,
          (ARRAY_AGG(${S.plan_name} ORDER BY ${S.created_at} DESC))[1] AS plan
        FROM ${S}
        WHERE ${and(eq(S.organization_id, org), sql`${S.status} <> 'CANCELLED'`, inRange(ctx, day), branchWhere(ctx.scope, S.branch_id))}
        GROUP BY ${S.member_id}
      )
      SELECT ${M.member_code} AS "code", ${fullName} AS "member", ${mobile} AS "mobile", ${branches.name} AS "branch",
        (CASE WHEN b.first_day >= ${ctx.from}::date THEN 'New client' ELSE 'Renewing client' END) AS "client_type",
        b.first_day::text AS "first_sale", b.last_day::text AS "last_sale", b.plan AS "plan", b.n AS "memberships",
        b.total::float8 AS "total", LEAST(b.paid, b.total)::float8 AS "paid", GREATEST(b.total - b.paid, 0)::float8 AS "balance",
        ${M.id}::text AS "_id"
      FROM (SELECT bought.*, firsts.first_day FROM bought JOIN firsts ON firsts.member_id = bought.member_id) b
      JOIN ${M} ON ${M.id} = b.member_id
      LEFT JOIN ${branches} ON ${branches.id} = ${M.branch_id}
      WHERE ${and(memberFilters, kind)}`,
    order: sql.raw(`r."last_sale" DESC, r."member", r."_id"`),
  };
}

export const newClients = (ctx: ReportContext): ReportQuery => clientsWhoBought(ctx, "new");
export const oldRenewingClients = (ctx: ReportContext): ReportQuery => clientsWhoBought(ctx, "old");
export const newRenewingClients = (ctx: ReportContext): ReportQuery => clientsWhoBought(ctx, "both");

/**
 * People whose last membership ended in the dates (before today) and who have not bought another:
 * clients to call. Most recently gone first.
 */
export function nonRenewingClients(ctx: ReportContext): ReportQuery {
  const org = ctx.organizationId;
  return {
    inner: sql`WITH last_sub AS (
        SELECT DISTINCT ON (x.member_id) x.member_id, x.plan_name, x.end_date, x.total_amount,
          COUNT(*) OVER (PARTITION BY x.member_id)::int AS n,
          SUM(GREATEST(x.total_amount - ${paidFor("subscription_id", sql.raw("x.id") as never)}, 0)) OVER (PARTITION BY x.member_id) AS owed
        FROM ${S} x WHERE x.organization_id = ${org}::uuid AND x.status <> 'CANCELLED'
        ORDER BY x.member_id, x.end_date DESC, x.created_at DESC
      )
      SELECT ${M.member_code} AS "code", ${fullName} AS "member", ${mobile} AS "mobile", ${branches.name} AS "branch",
        l.plan_name AS "last_plan", l.end_date::text AS "ended", (${today(ctx)} - l.end_date)::int AS "days_since",
        l.n AS "memberships", l.owed::float8 AS "balance", ${M.id}::text AS "_id"
      FROM last_sub l
      JOIN ${M} ON ${M.id} = l.member_id
      LEFT JOIN ${branches} ON ${branches.id} = ${M.branch_id}
      WHERE ${and(
        eq(M.organization_id, org),
        memberWhere(ctx.scope),
        sql`l.end_date BETWEEN ${ctx.from}::date AND ${ctx.to}::date AND l.end_date < ${today(ctx)}`,
        ctx.filters.branchId ? eq(M.branch_id, ctx.filters.branchId) : undefined,
        ctx.filters.departmentId ? eq(M.department_id, ctx.filters.departmentId) : undefined,
        ...peopleConditions(ctx)
      )}`,
    order: sql.raw(`r."ended" DESC, r."member", r."_id"`),
  };
}

/**
 * Per trainer: the clients and memberships they look after in the dates, and the sessions, meaning
 * the days those clients came in while a membership with that trainer ran (branch time zone). A day
 * counts once per client even when two memberships overlap. Busiest first.
 */
export function trainerSessions(ctx: ReportContext): ReportQuery {
  const org = ctx.organizationId;
  return {
    inner: sql`WITH mine AS (
        SELECT ${S.trainer_user_id} AS trainer_id, ${S.member_id} AS member_id, ${S.start_date} AS start_date, ${S.end_date} AS end_date
        FROM ${S} JOIN ${M} ON ${M.id} = ${S.member_id}
        WHERE ${and(
          eq(S.organization_id, org),
          sql`${S.status} <> 'CANCELLED' AND ${S.trainer_user_id} IS NOT NULL`,
          sql`${S.start_date} <= ${ctx.to}::date AND ${S.end_date} >= ${ctx.from}::date`,
          memberWhere(ctx.scope),
          branchWhere(ctx.scope, S.branch_id),
          ctx.filters.branchId ? eq(S.branch_id, ctx.filters.branchId) : undefined
        )}
      ), days AS (
        SELECT DISTINCT m.trainer_id, m.member_id, (p.punched_at AT TIME ZONE b.timezone)::date AS day
        FROM mine m
        JOIN punches p ON p.member_id = m.member_id AND p.organization_id = ${org}::uuid
          AND p.punched_at >= (${ctx.from}::date - 1)::timestamptz AND p.punched_at < (${ctx.to}::date + 2)::timestamptz
          AND p.device_pin IS DISTINCT FROM '0'
        LEFT JOIN devices d ON d.id = p.device_id
        JOIN members pm ON pm.id = p.member_id
        JOIN branches b ON b.id = COALESCE(d.branch_id, pm.branch_id)
        WHERE (p.punched_at AT TIME ZONE b.timezone)::date
          BETWEEN GREATEST(m.start_date, ${ctx.from}::date) AND LEAST(m.end_date, ${ctx.to}::date)
      ), per_trainer AS (
        SELECT trainer_id, count(DISTINCT member_id)::int AS clients, count(*)::int AS memberships FROM mine GROUP BY trainer_id
      ), sessions AS (
        SELECT trainer_id, count(*)::int AS n FROM days GROUP BY trainer_id
      )
      SELECT COALESCE((SELECT NULLIF(TRIM(tm.first_name || ' ' || COALESCE(tm.last_name, '')), '') FROM users u
          JOIN members tm ON tm.id = u.member_id WHERE u.id = pt.trainer_id),
          (SELECT COALESCE(u.email, u.username) FROM users u WHERE u.id = pt.trainer_id)) AS "trainer",
        pt.clients AS "clients", pt.memberships AS "memberships", COALESCE(s.n, 0) AS "sessions",
        ROUND(COALESCE(s.n, 0)::numeric / NULLIF(pt.clients, 0), 1)::float8 AS "per_client",
        pt.trainer_id::text AS "_id"
      FROM per_trainer pt LEFT JOIN sessions s ON s.trainer_id = pt.trainer_id`,
    order: sql.raw(`r."sessions" DESC, r."trainer", r."_id"`),
  };
}
