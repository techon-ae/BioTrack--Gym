import { Injectable, NotFoundException } from "@nestjs/common";
import {
  and,
  asc,
  branches,
  desc,
  eq,
  ilike,
  inArray,
  member_subscription_events,
  member_subscriptions as s,
  members,
  organizations,
  or,
  member_photos,
  payment_methods,
  trainers,
  payments,
  sql,
  subscription_categories,
  subscription_plans,
  users,
} from "@biometric/db";
import {
  daysLeft,
  expiryRange,
  fromCents,
  toCents,
  localDateOf,
  type ReportColumn,
  type ReportRow,
  SUBSCRIPTION_STATUS_LABEL,
  permittedDaysText,
  type SubscriptionStatus,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { branchWhere, memberWhere, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { orgOf } from "../gym-setup/setup-util";
import { optionPaging, type OptionPaging } from "../../common/utils/option-paging";
import type { MembershipListQueryDto } from "./dto/memberships.dto";

/** One membership as the list, the detail and the invoice show it. */
export interface MembershipRow {
  id: string;
  invoiceNumber: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  memberPhone: string | null;
  planId: string;
  planName: string;
  categoryName: string | null;
  branchId: string;
  branchName: string;
  trainerId: string | null;
  trainerName: string | null;
  startDate: string;
  endDate: string;
  status: string;
  permittedDays: number[] | null;
  visitLimit: number | null;
  visitsUsed: number;
  price: string;
  discountId: string | null;
  discountAmount: string;
  totalAmount: string;
  paidAmount: string;
  stoppedOn: string | null;
  stopDaysUsed: number;
  maxStopDays: number;
  renewedFromId: string | null;
  nextDueDate: string | null;
  notes: string | null;
  createdAt: Date;
}

export interface MembershipPayment {
  id: string;
  amount: string;
  method: string;
  paidAt: Date;
  reference: string | null;
  voidedAt: Date | null;
}

export interface MembershipEvent {
  id: string;
  event: string;
  eventDate: string;
  oldEndDate: string | null;
  newEndDate: string | null;
  reason: string | null;
  by: string | null;
  createdAt: Date;
}

export interface MemberSummary {
  memberId: string;
  planName: string;
  endDate: string;
  status: string;
  /** Only while running: days including today. */
  daysLeft: number | null;
  /** Owed on all their memberships. */
  balance: string;
}

export interface Option {
  id: string;
  name: string;
}

/**
 * SQL pieces shared by the membership list, the detail and the export. `today` is the
 * company's local date, so "expired" and "ends in 7 days" follow the gym's own calendar.
 */

/** The status a membership has today (saved status, then its dates). */
const statusSql = (today: string) => sql<string>`CASE
  WHEN ${s.status} IN ('STOPPED', 'CANCELLED') THEN ${s.status}::text
  WHEN ${s.end_date} < ${today}::date THEN 'EXPIRED'
  WHEN ${s.start_date} > ${today}::date THEN 'PENDING'
  ELSE 'ACTIVE' END`;

/** Money received for the membership (voided payments do not count). */
const paidSql = sql<string>`COALESCE((
  SELECT SUM(p.amount) FROM ${payments} p WHERE p.subscription_id = ${s.id} AND p.voided_at IS NULL
), 0)::numeric(12,2)::text`;

/** The trainer's name. */
const trainerNameSql = sql<string | null>`(SELECT t.name FROM ${trainers} t WHERE t.id = ${s.trainer_id})`;

const memberNameSql = sql<string>`TRIM(${members.first_name} || ' ' || COALESCE(${members.last_name}, ''))`;

/** Columns of one membership row, for the list, the detail and the export. */
const membershipColumns = (today: string) => ({
  id: s.id,
  invoiceNumber: s.invoice_number,
  memberId: s.member_id,
  memberName: memberNameSql,
  memberCode: members.member_code,
  memberPhone: sql<string | null>`COALESCE(${members.mobile}, ${members.phone})`,
  planId: s.plan_id,
  planName: s.plan_name,
  categoryName: subscription_categories.name,
  branchId: s.branch_id,
  branchName: branches.name,
  trainerId: s.trainer_id,
  trainerName: trainerNameSql,
  startDate: s.start_date,
  endDate: s.end_date,
  status: statusSql(today),
  permittedDays: s.permitted_days,
  visitLimit: s.visit_limit,
  visitsUsed: s.visits_used,
  price: s.price,
  discountId: s.discount_id,
  discountAmount: s.discount_amount,
  totalAmount: s.total_amount,
  paidAmount: paidSql,
  stoppedOn: s.stopped_on,
  stopDaysUsed: s.stop_days_used,
  maxStopDays: s.max_stop_days,
  renewedFromId: s.renewed_from_id,
  nextDueDate: s.next_due_date,
  notes: s.notes,
  createdAt: s.created_at,
});

const MAX_EXPORT_ROWS = 10_000;
const MEMBER_OPTIONS_LIMIT = 50;


/** Reading memberships: list with filters, one membership with its history, pickers, export. */
@Injectable()
export class MembershipsService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  /** The company's own date today. */
  async today(organizationId: string): Promise<string> {
    const [org] = await this.db
      .select({ tz: organizations.default_timezone })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    return localDateOf(new Date(), org?.tz || "UTC");
  }

  private where(user: UserResponseDto, today: string, q: MembershipListQueryDto) {
    const scope = scopeOf(user);
    const status = statusSql(today);
    const range = q.expiry ? expiryRange(q.expiry, today) : null;
    const search = q.search?.trim();
    const like = search ? `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    return and(
      eq(s.organization_id, orgOf(user)),
      memberWhere(scope),
      branchWhere(scope, s.branch_id),
      q.branchId ? eq(s.branch_id, q.branchId) : undefined,
      q.planId ? eq(s.plan_id, q.planId) : undefined,
      q.categoryId ? eq(subscription_plans.category_id, q.categoryId) : undefined,
      q.trainerId ? eq(s.trainer_id, q.trainerId) : undefined,
      q.memberId ? eq(s.member_id, q.memberId) : undefined,
      q.status ? sql`${status} = ${q.status}` : undefined,
      // Expiry groups leave out cancelled memberships; "expired" also leaves out stopped ones.
      range ? sql`${s.status} <> 'CANCELLED'` : undefined,
      range && q.expiry === "EXPIRED" ? sql`${s.status} <> 'STOPPED'` : undefined,
      range?.from ? sql`${s.end_date} >= ${range.from}::date` : undefined,
      range?.to ? sql`${s.end_date} <= ${range.to}::date` : undefined,
      q.startFrom ? sql`${s.start_date} >= ${q.startFrom}::date` : undefined,
      q.startTo ? sql`${s.start_date} <= ${q.startTo}::date` : undefined,
      q.endFrom ? sql`${s.end_date} >= ${q.endFrom}::date` : undefined,
      q.endTo ? sql`${s.end_date} <= ${q.endTo}::date` : undefined,
      q.unpaid || q.overdue ? sql`${s.total_amount} > ${paidSql}::numeric` : undefined,
      q.latest
        ? sql`NOT EXISTS (SELECT 1 FROM member_subscriptions n WHERE n.member_id = ${s.member_id} AND n.id <> ${s.id} AND n.status <> 'CANCELLED' AND (n.end_date > ${s.end_date} OR (n.end_date = ${s.end_date} AND n.created_at > ${s.created_at})))`
        : undefined,
      q.overdue ? sql`${s.next_due_date} < ${today}::date AND ${s.status} <> 'CANCELLED'` : undefined,
      like
        ? or(
            ilike(members.first_name, like),
            ilike(members.last_name, like),
            ilike(memberNameSql, like),
            ilike(members.member_code, like),
            ilike(members.mobile, like),
            ilike(members.phone, like),
            ilike(s.invoice_number, like)
          )
        : undefined
    );
  }

  /** One query with every join a membership row needs. */
  private rows(user: UserResponseDto, today: string, q: MembershipListQueryDto, limit: number, offset: number): Promise<MembershipRow[]> {
    return this.db
      .select(membershipColumns(today))
      .from(s)
      .innerJoin(members, eq(members.id, s.member_id))
      .innerJoin(subscription_plans, eq(subscription_plans.id, s.plan_id))
      .leftJoin(subscription_categories, eq(subscription_categories.id, subscription_plans.category_id))
      .innerJoin(branches, eq(branches.id, s.branch_id))
      .where(this.where(user, today, q))
      .orderBy(desc(s.created_at), desc(s.invoice_number))
      .limit(limit)
      .offset(offset);
  }

  async list(user: UserResponseDto, q: MembershipListQueryDto): Promise<{ items: MembershipRow[]; total: number; page: number; pageSize: number; today: string; counts: Record<"ALL" | "WEEK" | "MONTH" | "EXPIRED", number> }> {
    const org = orgOf(user);
    const today = await this.today(org);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const [items, [{ total }], counts] = await Promise.all([
      this.rows(user, today, q, pageSize, (page - 1) * pageSize),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(s)
        .innerJoin(members, eq(members.id, s.member_id))
        .innerJoin(subscription_plans, eq(subscription_plans.id, s.plan_id))
        .where(this.where(user, today, q)),
      this.expiryCounts(user, today, q),
    ]);
    return { items, total, page, pageSize, today, counts };
  }

  /** How many fall in each expiry group with the other filters applied (for the filter tabs). */
  private async expiryCounts(user: UserResponseDto, today: string, q: MembershipListQueryDto) {
    const entries = await Promise.all(
      (["ALL", "WEEK", "MONTH", "EXPIRED"] as const).map(async (expiry) => {
        const [{ n }] = await this.db
          .select({ n: sql<number>`count(*)::int` })
          .from(s)
          .innerJoin(members, eq(members.id, s.member_id))
          .innerJoin(subscription_plans, eq(subscription_plans.id, s.plan_id))
          .where(this.where(user, today, { ...q, expiry }));
        return [expiry, n] as const;
      })
    );
    return Object.fromEntries(entries) as Record<"ALL" | "WEEK" | "MONTH" | "EXPIRED", number>;
  }

  /**
   * For the members list: each person's current membership (running or stopped, else the next
   * one, else the last one) and what they still owe on all of them. Cancelled ones are left out.
   */
  async memberSummary(user: UserResponseDto, ids: string[]): Promise<MemberSummary[]> {
    if (ids.length === 0) return [];
    const today = await this.today(orgOf(user));
    const scope = scopeOf(user);
    const rows = await this.db
      .select({
        memberId: s.member_id,
        planName: s.plan_name,
        endDate: s.end_date,
        status: statusSql(today),
        total: s.total_amount,
        paid: paidSql,
      })
      .from(s)
      .innerJoin(members, eq(members.id, s.member_id))
      .where(
        and(
          eq(s.organization_id, orgOf(user)),
          memberWhere(scope),
          branchWhere(scope, s.branch_id),
          inArray(s.member_id, ids),
          sql`${s.status} <> 'CANCELLED'`
        )
      )
      .orderBy(desc(s.end_date));
    const rank = (status: string) => (status === "ACTIVE" || status === "STOPPED" ? 0 : status === "PENDING" ? 1 : 2);
    const best = new Map<string, (typeof rows)[number]>();
    const owed = new Map<string, number>();
    for (const r of rows) {
      owed.set(r.memberId, (owed.get(r.memberId) ?? 0) + toCents(r.total) - toCents(r.paid));
      const found = best.get(r.memberId);
      // Rows come latest end first, so among equals the latest one stays.
      if (!found || rank(r.status) < rank(found.status)) best.set(r.memberId, r);
    }
    return [...best.values()].map((r) => ({
      memberId: r.memberId,
      planName: r.planName,
      endDate: r.endDate,
      status: r.status,
      daysLeft: r.status === "ACTIVE" ? daysLeft(r.endDate, today) : null,
      balance: fromCents(owed.get(r.memberId) ?? 0),
    }));
  }

  /** One membership the person may see, else 404. */
  async row(user: UserResponseDto, id: string, today?: string): Promise<MembershipRow> {
    const day = today ?? (await this.today(orgOf(user)));
    const [row] = await this.db
      .select(membershipColumns(day))
      .from(s)
      .innerJoin(members, eq(members.id, s.member_id))
      .innerJoin(subscription_plans, eq(subscription_plans.id, s.plan_id))
      .leftJoin(subscription_categories, eq(subscription_categories.id, subscription_plans.category_id))
      .innerJoin(branches, eq(branches.id, s.branch_id))
      .where(and(eq(s.id, id), this.where(user, day, {})));
    if (!row) throw new NotFoundException("Membership not found.");
    return row;
  }

  async detail(user: UserResponseDto, id: string): Promise<MembershipRow & { today: string; events: MembershipEvent[]; payments: MembershipPayment[] }> {
    const today = await this.today(orgOf(user));
    const membership = await this.row(user, id, today);
    const [events, paid] = await Promise.all([
      this.db
        .select({
          id: member_subscription_events.id,
          event: member_subscription_events.event,
          eventDate: member_subscription_events.event_date,
          oldEndDate: member_subscription_events.old_end_date,
          newEndDate: member_subscription_events.new_end_date,
          reason: member_subscription_events.reason,
          by: sql<string | null>`COALESCE(${users.email}, ${users.username})`,
          createdAt: member_subscription_events.created_at,
        })
        .from(member_subscription_events)
        .leftJoin(users, eq(users.id, member_subscription_events.user_id))
        .where(eq(member_subscription_events.subscription_id, id))
        .orderBy(asc(member_subscription_events.created_at)),
      this.payments(id),
    ]);
    return { ...membership, today, events, payments: paid };
  }

  payments(subscriptionId: string): Promise<MembershipPayment[]> {
    return this.db
      .select({
        id: payments.id,
        amount: payments.amount,
        method: payment_methods.name,
        paidAt: payments.paid_at,
        reference: payments.reference,
        voidedAt: payments.voided_at,
      })
      .from(payments)
      .innerJoin(payment_methods, eq(payment_methods.id, payments.payment_method_id))
      .where(eq(payments.subscription_id, subscriptionId))
      .orderBy(asc(payments.paid_at));
  }

  /** Members the person may sell to, by name, code or phone (for the picker). */
  memberOptions(user: UserResponseDto, search?: string, paging: OptionPaging = optionPaging(undefined, undefined, MEMBER_OPTIONS_LIMIT)): Promise<(Option & { code: string; phone: string | null; branchId: string; photoUpdatedAt: Date | null; exact: boolean })[]> {
    const scope = scopeOf(user);
    const q = search?.trim();
    // True when the text is exactly this member's card, User ID or member code (a scan), not a partial match.
    const exactSql = q ? sql<boolean>`COALESCE(${members.card_no} = ${q} OR ${members.device_pin} = ${q} OR lower(${members.member_code}) = lower(${q}), false)` : sql<boolean>`false`;
    const like = q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    return this.db
      .select({
        id: members.id,
        name: memberNameSql,
        code: members.member_code,
        phone: sql<string | null>`COALESCE(${members.mobile}, ${members.phone})`,
        branchId: members.branch_id,
        photoUpdatedAt: member_photos.updated_at,
        exact: exactSql,
      })
      .from(members)
      .leftJoin(member_photos, eq(member_photos.member_id, members.id))
      .where(
        and(
          eq(members.organization_id, orgOf(user)),
          sql`${members.status} <> 'TERMINATED'`,
          memberWhere(scope),
          // Also the card number and the User ID, so a scanned card finds its owner.
          like
            ? or(ilike(memberNameSql, like), ilike(members.member_code, like), ilike(members.mobile, like), ilike(members.phone, like), ilike(members.card_no, like), ilike(members.device_pin, like))
            : undefined
        )
      )
      // An exact card, User ID or member code comes first.
      .orderBy(
        ...(q ? [sql`${exactSql} DESC`] : []),
        asc(members.first_name),
        asc(members.id)
      )
      .limit(paging.limit)
      .offset(paging.offset);
  }

  /** Active trainers that can be named on a membership. */
  trainerOptions(user: UserResponseDto): Promise<Option[]> {
    return this.db
      .select({ id: trainers.id, name: trainers.name })
      .from(trainers)
      .where(and(eq(trainers.organization_id, orgOf(user)), eq(trainers.is_active, true)))
      .orderBy(asc(trainers.name));
  }

  static readonly EXPORT_COLUMNS: ReportColumn[] = [
    { key: "invoiceNumber", label: "Invoice", type: "text" },
    { key: "memberCode", label: "Member code", type: "text" },
    { key: "memberName", label: "Member", type: "text" },
    { key: "memberPhone", label: "Phone", type: "text" },
    { key: "planName", label: "Plan", type: "text" },
    { key: "categoryName", label: "Plan group", type: "text" },
    { key: "branchName", label: "Branch", type: "text" },
    { key: "trainerName", label: "Trainer", type: "text" },
    { key: "startDate", label: "Start", type: "date" },
    { key: "endDate", label: "End", type: "date" },
    { key: "status", label: "Status", type: "text" },
    { key: "days", label: "Permitted days", type: "text" },
    { key: "price", label: "Price", type: "number" },
    { key: "discountAmount", label: "Discount", type: "number" },
    { key: "totalAmount", label: "Final price", type: "number" },
    { key: "paidAmount", label: "Paid", type: "number" },
    { key: "balance", label: "Balance", type: "number" },
  ];

  /** Rows for the Excel file, with the same filters as the list. */
  async exportRows(user: UserResponseDto, q: MembershipListQueryDto): Promise<ReportRow[]> {
    const today = await this.today(orgOf(user));
    const rows = await this.rows(user, today, q, MAX_EXPORT_ROWS, 0);
    return rows.map((r) => ({
      invoiceNumber: r.invoiceNumber,
      memberCode: r.memberCode,
      memberName: r.memberName,
      memberPhone: r.memberPhone,
      planName: r.planName,
      categoryName: r.categoryName,
      branchName: r.branchName,
      trainerName: r.trainerName,
      startDate: r.startDate,
      endDate: r.endDate,
      status: SUBSCRIPTION_STATUS_LABEL[r.status as SubscriptionStatus] ?? r.status,
      days: permittedDaysText(r.permittedDays),
      price: Number(r.price),
      discountAmount: Number(r.discountAmount),
      totalAmount: Number(r.totalAmount),
      paidAmount: Number(r.paidAmount),
      balance: Math.round((Number(r.totalAmount) - Number(r.paidAmount)) * 100) / 100,
    }));
  }
}
