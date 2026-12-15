import { BadRequestException, Injectable } from "@nestjs/common";
import {
  and,
  asc,
  branches,
  desc,
  devices,
  eq,
  gym_settings,
  invoices,
  member_subscriptions,
  members,
  organizations,
  payments,
  products,
  punches,
  sql,
  stock_movements,
} from "@biometric/db";
import {
  CHECKIN_LIST_LIMIT,
  EXPIRING_LIST_LIMIT,
  Role,
  dashboardRange,
  daysLeft,
  hasPermission,
  localDateOf,
  addDays,
  trendDates,
  type DashboardCheckInItem,
  type DashboardExpiringItem,
  type DashboardLowStockItem,
  type GymDashboard,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { branchWhere, memberWhere, narrowToBranch, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { orgOf } from "../gym-setup/setup-util";
import type { GymDashboardQueryDto } from "./dashboard.dto";

const S = member_subscriptions;
const I = invoices;
const M = members;
const LOW_STOCK_LIST = 5;

type Cond = ReturnType<typeof sql>;

/** A membership that is running today: not stopped or cancelled, and today is inside its dates. */
const runningOn = (today: string): Cond =>
  sql`${S.status} NOT IN ('STOPPED', 'CANCELLED') AND ${S.start_date} <= ${today}::date AND ${S.end_date} >= ${today}::date`;

const money = (value: Cond) => sql<string>`COALESCE(${value}, 0)::numeric(14,2)::text`;

/** Money received towards a membership or an invoice (voided payments do not count). */
const paidOn = (column: "subscription_id" | "invoice_id", id: Parameters<typeof eq>[0]): Cond =>
  sql`COALESCE((SELECT SUM(p.amount) FROM ${payments} p WHERE p.${sql.raw(column)} = ${id} AND p.voided_at IS NULL), 0)`;

/** The gym's dashboard: sales, what is owed, memberships about to end, check-ins and low stock. */
@Injectable()
export class DashboardService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  async gym(user: UserResponseDto, q: GymDashboardQueryDto): Promise<GymDashboard> {
    const org = orgOf(user);
    const scope = scopeOf(user);
    const allowed = (module: Parameters<typeof hasPermission>[1]) =>
      user.role === Role.COMPANY_ADMIN || hasPermission(user.permissions?.modules, module, "read");
    const canSubs = allowed("memberships");
    const canShop = allowed("invoices") || allowed("pos");
    const canBuy = allowed("stock_invoices");

    const [company] = await this.db
      .select({ zone: organizations.default_timezone, currency: organizations.currency })
      .from(organizations)
      .where(eq(organizations.id, org));
    const [settings] = await this.db.select({ currency: gym_settings.currency }).from(gym_settings).where(eq(gym_settings.organization_id, org));
    const today = localDateOf(new Date(), company?.zone || "UTC");
    const period = q.period ?? "today";
    const range = dashboardRange(period, today, { from: q.from, to: q.to });
    if (!range) throw new BadRequestException("Choose two valid dates, the first not after the last, within one year.");
    const days = q.expiryDays ?? 7;
    const branchId = q.branchId;
    if (branchId && scope.branchIds && !scope.branchIds.includes(branchId)) {
      throw new BadRequestException("That branch is not in your data access.");
    }

    const zone = sql`${company?.zone || "UTC"}`;
    const subDay = sql`((${S.created_at} AT TIME ZONE ${zone})::date)`;
    const subWhere = (...extra: (Cond | undefined)[]) =>
      and(eq(S.organization_id, org), memberWhere(scope), branchWhere(scope, S.branch_id), branchId ? eq(S.branch_id, branchId) : undefined, ...extra);
    // Walk-in sales have no member: they show only to accounts that see everyone or a whole branch.
    const byCustomer = scope.members.by === "ALL" || scope.members.by === "BRANCH" ? undefined : memberWhere(scope);
    const saleWhere = (kind: "SALE" | "PURCHASE", ...extra: (Cond | undefined)[]) =>
      and(
        eq(I.organization_id, org),
        sql`${I.kind} = ${kind} AND ${I.status} = 'POSTED'`,
        branchWhere(scope, I.branch_id),
        kind === "SALE" ? byCustomer : undefined,
        branchId ? eq(I.branch_id, branchId) : undefined,
        ...extra
      );
    const subsSum = async (from: string, to: string) => {
      const [row] = await this.db
        .select({ v: money(sql`SUM(${S.total_amount})`) })
        .from(S)
        .innerJoin(M, eq(M.id, S.member_id))
        .where(subWhere(sql`${S.status} <> 'CANCELLED'`, sql`${subDay} BETWEEN ${from}::date AND ${to}::date`));
      return row?.v ?? "0.00";
    };
    const invoiceSum = async (kind: "SALE" | "PURCHASE", from: string, to: string) => {
      const base = byCustomer && kind === "SALE"
        ? this.db.select({ v: money(sql`SUM(${I.total})`) }).from(I).leftJoin(M, eq(M.id, I.member_id))
        : this.db.select({ v: money(sql`SUM(${I.total})`) }).from(I);
      const [row] = await base.where(saleWhere(kind, sql`${I.invoice_date} BETWEEN ${from}::date AND ${to}::date`));
      return row?.v ?? "0.00";
    };

    const sales = await this.salesBlock({ canSubs, canShop, canBuy, range, subsSum, invoiceSum });
    const balances = await this.balancesBlock({ canSubs, canShop, canBuy, subWhere, saleWhere, byCustomer });
    const memberBlock = await this.membersBlock({ user, canSubs, today, days, subWhere, org, branchId });
    const trend = canSubs || canShop ? await this.trendBlock({ today, canSubs, canShop, subsSum, invoiceSum }) : null;
    const expiring = canSubs ? await this.expiringBlock({ today, days, subWhere }) : null;
    const checkIns = await this.checkInsBlock({ user, today, org, branchId });
    const stock = allowed("products") || canBuy ? await this.stockBlock(org, narrowToBranch(scope, branchId)) : null;

    return {
      period,
      from: range.from,
      to: range.to,
      today,
      currency: settings?.currency || company?.currency || "AED",
      sales,
      balances,
      members: memberBlock,
      trend,
      expiring,
      checkIns,
      stock,
    };
  }

  private async salesBlock(a: {
    canSubs: boolean;
    canShop: boolean;
    canBuy: boolean;
    range: { from: string; to: string };
    subsSum: (from: string, to: string) => Promise<string>;
    invoiceSum: (kind: "SALE" | "PURCHASE", from: string, to: string) => Promise<string>;
  }): Promise<GymDashboard["sales"]> {
    if (!a.canSubs && !a.canShop && !a.canBuy) return null;
    const { from, to } = a.range;
    const [subscriptions, pos, purchases] = await Promise.all([
      a.canSubs ? a.subsSum(from, to) : null,
      a.canShop ? a.invoiceSum("SALE", from, to) : null,
      a.canBuy ? a.invoiceSum("PURCHASE", from, to) : null,
    ]);
    const total = (Number(subscriptions ?? 0) + Number(pos ?? 0)).toFixed(2);
    return { total, pos, subscriptions, purchases };
  }

  /** What members owe and what is owed to suppliers, as of now. */
  private async balancesBlock(a: {
    canSubs: boolean;
    canShop: boolean;
    canBuy: boolean;
    subWhere: (...extra: (Cond | undefined)[]) => Cond | undefined;
    saleWhere: (kind: "SALE" | "PURCHASE", ...extra: (Cond | undefined)[]) => Cond | undefined;
    byCustomer: Cond | undefined;
  }): Promise<GymDashboard["balances"]> {
    if (!a.canSubs && !a.canShop && !a.canBuy) return null;
    const owedSubs = async () => {
      const [row] = await this.db
        .select({ v: sql<string>`COALESCE(SUM(GREATEST(${S.total_amount} - ${paidOn("subscription_id", S.id)}, 0)), 0)::numeric(14,2)::text` })
        .from(S)
        .innerJoin(M, eq(M.id, S.member_id))
        .where(a.subWhere(sql`${S.status} <> 'CANCELLED'`));
      return row?.v ?? "0.00";
    };
    const owedInvoices = async (kind: "SALE" | "PURCHASE") => {
      const column = sql<string>`COALESCE(SUM(GREATEST(${I.total} - ${paidOn("invoice_id", I.id)}, 0)), 0)::numeric(14,2)::text`;
      const base = a.byCustomer && kind === "SALE" ? this.db.select({ v: column }).from(I).leftJoin(M, eq(M.id, I.member_id)) : this.db.select({ v: column }).from(I);
      const [row] = await base.where(a.saleWhere(kind));
      return row?.v ?? "0.00";
    };
    const [subs, shop, payables] = await Promise.all([
      a.canSubs ? owedSubs() : null,
      a.canShop ? owedInvoices("SALE") : null,
      a.canBuy ? owedInvoices("PURCHASE") : null,
    ]);
    const receivables = a.canSubs || a.canShop ? (Number(subs ?? 0) + Number(shop ?? 0)).toFixed(2) : null;
    return { receivables, payables };
  }

  /** Active members, ones ending within 7 days, and different people who punched today. */
  private async membersBlock(a: {
    user: UserResponseDto;
    canSubs: boolean;
    today: string;
    days: number;
    subWhere: (...extra: (Cond | undefined)[]) => Cond | undefined;
    org: string;
    branchId?: string;
  }): Promise<GymDashboard["members"]> {
    const scope = scopeOf(a.user);
    const canPunches = a.user.role === Role.COMPANY_ADMIN || hasPermission(a.user.permissions?.modules, "punches", "read");
    if (!a.canSubs && !canPunches) return null;
    const people = (extra: Cond) =>
      this.db
        .select({ n: sql<number>`count(DISTINCT ${S.member_id})::int` })
        .from(S)
        .innerJoin(M, eq(M.id, S.member_id))
        .where(a.subWhere(extra))
        .then((r) => r[0]?.n ?? 0);
    const [active, expiringSoon, checkIns] = await Promise.all([
      a.canSubs ? people(runningOn(a.today)) : null,
      a.canSubs ? people(sql`${runningOn(a.today)} AND ${S.end_date} <= ${addDays(a.today, a.days - 1)}::date`) : null,
      canPunches
        ? this.db
            .select({ n: sql<number>`count(DISTINCT ${punches.member_id})::int` })
            .from(punches)
            .innerJoin(M, eq(M.id, punches.member_id))
            .where(
              and(
                eq(punches.organization_id, a.org),
                // Wide bounds use the (company, time) index; the exact local day is checked on the branch's clock below.
                sql`${punches.punched_at} >= (${a.today}::date - 1)::timestamptz AND ${punches.punched_at} < (${a.today}::date + 2)::timestamptz`,
                sql`((${punches.punched_at} AT TIME ZONE COALESCE((SELECT b.timezone FROM ${branches} b WHERE b.id = ${M.branch_id}), 'UTC'))::date) = ${a.today}::date`,
                memberWhere(scope),
                a.branchId ? eq(M.branch_id, a.branchId) : undefined
              )
            )
            .then((r) => r[0]?.n ?? 0)
        : null,
    ]);
    return { active, expiringSoon, checkInsToday: checkIns };
  }

  /** Membership plus shop sales for each of the last 7 days. */
  private async trendBlock(a: {
    today: string;
    canSubs: boolean;
    canShop: boolean;
    subsSum: (from: string, to: string) => Promise<string>;
    invoiceSum: (kind: "SALE" | "PURCHASE", from: string, to: string) => Promise<string>;
  }): Promise<GymDashboard["trend"]> {
    return Promise.all(
      trendDates(a.today).map(async (date) => {
        const [subs, shop] = await Promise.all([a.canSubs ? a.subsSum(date, date) : "0", a.canShop ? a.invoiceSum("SALE", date, date) : "0"]);
        return { date, total: (Number(subs) + Number(shop)).toFixed(2) };
      })
    );
  }

  /** Memberships ending in the next `days` days (soonest first), leaving out people who already renewed. */
  private async expiringBlock(a: {
    today: string;
    days: number;
    subWhere: (...extra: (Cond | undefined)[]) => Cond | undefined;
  }): Promise<GymDashboard["expiring"]> {
    const where = a.subWhere(
      runningOn(a.today),
      sql`${S.end_date} <= ${addDays(a.today, a.days - 1)}::date`,
      sql`NOT EXISTS (SELECT 1 FROM ${S} n WHERE n.member_id = ${S.member_id} AND n.status NOT IN ('STOPPED', 'CANCELLED') AND n.end_date > ${S.end_date})`
    );
    const [rows, [count]] = await Promise.all([
      this.db
        .select({
          membershipId: S.id,
          memberId: S.member_id,
          first: M.first_name,
          last: M.last_name,
          code: M.member_code,
          planName: S.plan_name,
          endDate: S.end_date,
          phone: sql<string | null>`COALESCE(${M.mobile}, ${M.phone})`,
        })
        .from(S)
        .innerJoin(M, eq(M.id, S.member_id))
        .where(where)
        .orderBy(asc(S.end_date), asc(M.first_name))
        .limit(EXPIRING_LIST_LIMIT),
      this.db.select({ n: sql<number>`count(*)::int` }).from(S).innerJoin(M, eq(M.id, S.member_id)).where(where),
    ]);
    const items: DashboardExpiringItem[] = rows.map((r) => ({
      membershipId: r.membershipId,
      memberId: r.memberId,
      memberName: [r.first, r.last].filter(Boolean).join(" "),
      memberCode: r.code,
      planName: r.planName,
      endDate: r.endDate,
      daysLeft: daysLeft(r.endDate, a.today),
      phone: r.phone,
    }));
    return { days: a.days, total: count?.n ?? 0, items };
  }

  /** Today's latest punches (newest first) with the member's branch clock and the terminal's name. */
  private async checkInsBlock(a: { user: UserResponseDto; today: string; org: string; branchId?: string }): Promise<GymDashboard["checkIns"]> {
    const scope = scopeOf(a.user);
    const canPunches = a.user.role === Role.COMPANY_ADMIN || hasPermission(a.user.permissions?.modules, "punches", "read");
    if (!canPunches) return null;
    const zone = sql`COALESCE((SELECT b.timezone FROM ${branches} b WHERE b.id = ${M.branch_id}), 'UTC')`;
    const local = sql`(${punches.punched_at} AT TIME ZONE ${zone})`;
    const where = and(
      eq(punches.organization_id, a.org),
      sql`${punches.punched_at} >= (${a.today}::date - 1)::timestamptz AND ${punches.punched_at} < (${a.today}::date + 2)::timestamptz`,
      sql`(${local})::date = ${a.today}::date`,
      memberWhere(scope),
      a.branchId ? eq(M.branch_id, a.branchId) : undefined
    );
    const [rows, [count]] = await Promise.all([
      this.db
        .select({
          memberId: M.id,
          first: M.first_name,
          last: M.last_name,
          code: M.member_code,
          time: sql<string>`to_char(${local}, 'HH24:MI')`,
          deviceName: devices.name,
        })
        .from(punches)
        .innerJoin(M, eq(M.id, punches.member_id))
        .leftJoin(devices, eq(devices.id, punches.device_id))
        .where(where)
        .orderBy(desc(punches.punched_at))
        .limit(CHECKIN_LIST_LIMIT),
      this.db
        .select({ n: sql<number>`count(DISTINCT ${punches.member_id})::int` })
        .from(punches)
        .innerJoin(M, eq(M.id, punches.member_id))
        .where(where),
    ]);
    const items: DashboardCheckInItem[] = rows.map((r) => ({
      memberId: r.memberId,
      memberName: [r.first, r.last].filter(Boolean).join(" "),
      memberCode: r.code,
      time: r.time,
      deviceName: r.deviceName,
    }));
    return { total: count?.n ?? 0, items };
  }

  /** Counted products at or under their reorder level, lowest first. */
  private async stockBlock(org: string, branchIds: string[] | null): Promise<GymDashboard["stock"]> {
    const only =
      branchIds === null
        ? sql``
        : branchIds.length
          ? sql` AND m.branch_id IN (${sql.join(branchIds.map((id) => sql`${id}::uuid`), sql`, `)})`
          : sql` AND false`;
    const onHand = sql`(SELECT COALESCE(SUM(m.quantity), 0) FROM ${stock_movements} m WHERE m.product_id = ${products.id}${only})`;
    const where = and(
      eq(products.organization_id, org),
      eq(products.is_active, true),
      sql`${products.track_stock} AND ${products.reorder_level} IS NOT NULL AND ${onHand} <= ${products.reorder_level}`
    );
    const [rows, [count]] = await Promise.all([
      this.db
        .select({ productId: products.id, name: products.name, sku: products.sku, onHand: sql<string>`${onHand}::text`, reorderLevel: sql<string>`${products.reorder_level}::text` })
        .from(products)
        .where(where)
        .orderBy(sql`${onHand} - ${products.reorder_level}`, asc(products.name))
        .limit(LOW_STOCK_LIST),
      this.db.select({ n: sql<number>`count(*)::int` }).from(products).where(where),
    ]);
    const items: DashboardLowStockItem[] = rows;
    return { lowCount: count?.n ?? 0, items };
  }
}
