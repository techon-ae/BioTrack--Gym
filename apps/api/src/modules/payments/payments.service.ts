import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import {
  and,
  asc,
  branches,
  desc,
  eq,
  ilike,
  member_subscriptions as s,
  members,
  or,
  organizations,
  payment_methods,
  payments as p,
  sql,
  users,
} from "@biometric/db";
import { fromCents, hasPermission, localDateOf, toCents, type ReportColumn, type ReportRow } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import type { DbOrTx } from "../../common/utils/db-or-tx";
import { assertBranchesWritable, branchWhere, memberWhere, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { auditLine, orgOf, writeAudit } from "../gym-setup/setup-util";
import type { CreatePaymentDto, PaymentFiltersDto, PaymentListQueryDto, UpdatePaymentDto } from "./dto/payments.dto";

/** One payment as the list shows it. */
export interface PaymentRow {
  id: string;
  paidAt: Date;
  paidOn: string;
  amount: string;
  methodId: string;
  method: string;
  reference: string | null;
  notes: string | null;
  branchName: string;
  subscriptionId: string | null;
  invoiceNumber: string | null;
  planName: string | null;
  memberName: string | null;
  memberCode: string | null;
  memberPhone: string | null;
  memberEmail: string | null;
  receivedBy: string | null;
  voidedAt: Date | null;
  voidReason: string | null;
}

export interface MethodTotal {
  methodId: string;
  method: string;
  count: number;
  total: string;
}

/** A membership that still has money owed. */
export interface OpenMembership {
  id: string;
  invoiceNumber: string;
  memberName: string;
  memberCode: string;
  planName: string;
  owed: string;
}

const MAX_EXPORT_ROWS = 10_000;
const MAX_PDF_ROWS = 2_000;
const OPEN_LIMIT = 50;

const memberName = sql<string>`TRIM(${members.first_name} || ' ' || COALESCE(${members.last_name}, ''))`;
const likeOf = (search?: string) => {
  const q = search?.trim();
  return q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
};
/** Money already received for a membership (deleted payments do not count). */
const paidSql = sql<string>`COALESCE((SELECT SUM(x.amount) FROM ${p} x WHERE x.subscription_id = ${s.id} AND x.voided_at IS NULL), 0)`;

/** Money received: list, totals, add, change, delete (kept, marked as deleted) and export. */
@Injectable()
export class PaymentsService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  /** The company's time zone, currency and own date today. */
  private async company(organizationId: string) {
    const [org] = await this.db
      .select({ tz: organizations.default_timezone, currency: organizations.currency })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    const tz = org?.tz || "UTC";
    return { tz, currency: org?.currency || "AED", today: localDateOf(new Date(), tz) };
  }

  private where(user: UserResponseDto, tz: string, q: PaymentFiltersDto) {
    const scope = scopeOf(user);
    const like = likeOf(q.search);
    const day = sql`(${p.paid_at} AT TIME ZONE ${tz})::date`;
    return and(
      eq(p.organization_id, orgOf(user)),
      memberWhere(scope),
      branchWhere(scope, p.branch_id),
      q.branchId ? eq(p.branch_id, q.branchId) : undefined,
      q.methodId ? eq(p.payment_method_id, q.methodId) : undefined,
      q.from ? sql`${day} >= ${q.from}::date` : undefined,
      q.to ? sql`${day} <= ${q.to}::date` : undefined,
      q.voided ? undefined : sql`${p.voided_at} IS NULL`,
      like
        ? or(ilike(memberName, like), ilike(members.member_code, like), ilike(s.invoice_number, like), ilike(p.reference, like))
        : undefined
    );
  }

  private rows(user: UserResponseDto, tz: string, q: PaymentFiltersDto, limit: number, offset: number): Promise<PaymentRow[]> {
    return this.db
      .select({
        id: p.id,
        paidAt: p.paid_at,
        paidOn: sql<string>`(${p.paid_at} AT TIME ZONE ${tz})::date::text`,
        amount: p.amount,
        methodId: p.payment_method_id,
        method: payment_methods.name,
        reference: p.reference,
        notes: p.notes,
        branchName: branches.name,
        subscriptionId: p.subscription_id,
        invoiceNumber: s.invoice_number,
        planName: s.plan_name,
        memberName: sql<string | null>`NULLIF(${memberName}, '')`,
        memberCode: members.member_code,
        memberPhone: sql<string | null>`COALESCE(${members.mobile}, ${members.phone})`,
        memberEmail: members.email,
        receivedBy: sql<string | null>`COALESCE(${users.email}, ${users.username})`,
        voidedAt: p.voided_at,
        voidReason: p.void_reason,
      })
      .from(p)
      .innerJoin(payment_methods, eq(payment_methods.id, p.payment_method_id))
      .innerJoin(branches, eq(branches.id, p.branch_id))
      .leftJoin(members, eq(members.id, p.member_id))
      .leftJoin(s, eq(s.id, p.subscription_id))
      .leftJoin(users, eq(users.id, p.received_by_user_id))
      .where(this.where(user, tz, q))
      .orderBy(desc(p.paid_at), desc(p.created_at))
      .limit(limit)
      .offset(offset);
  }

  /** What came in by each method, with the list's filters. Deleted payments are never counted. */
  private totals(user: UserResponseDto, tz: string, q: PaymentFiltersDto): Promise<MethodTotal[]> {
    return this.db
      .select({
        methodId: payment_methods.id,
        method: payment_methods.name,
        count: sql<number>`count(*)::int`,
        total: sql<string>`SUM(${p.amount})::numeric(14,2)::text`,
      })
      .from(p)
      .innerJoin(payment_methods, eq(payment_methods.id, p.payment_method_id))
      .leftJoin(members, eq(members.id, p.member_id))
      .leftJoin(s, eq(s.id, p.subscription_id))
      .where(this.where(user, tz, { ...q, voided: false }))
      .groupBy(payment_methods.id, payment_methods.name, payment_methods.sort_order)
      .orderBy(asc(payment_methods.sort_order), asc(payment_methods.name));
  }

  async list(user: UserResponseDto, q: PaymentListQueryDto) {
    // Deleted (voided) payments are the audit trail: only someone who may delete payments looks at them.
    if (q.voided && !hasPermission(user.permissions?.modules, "payments", "delete")) {
      throw new ForbiddenException("You need the right to delete payments to see deleted payments.");
    }
    const { tz, currency, today } = await this.company(orgOf(user));
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const [items, [{ total }], totals] = await Promise.all([
      this.rows(user, tz, q, pageSize, (page - 1) * pageSize),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(p)
        .leftJoin(members, eq(members.id, p.member_id))
        .leftJoin(s, eq(s.id, p.subscription_id))
        .where(this.where(user, tz, q)),
      this.totals(user, tz, q),
    ]);
    const received = fromCents(totals.reduce((sum, t) => sum + toCents(t.total), 0));
    return { items, total, page, pageSize, totals, received, currency, today };
  }

  /** Payment methods for the filter and the form. */
  methods(user: UserResponseDto): Promise<{ id: string; name: string; isActive: boolean }[]> {
    return this.db
      .select({ id: payment_methods.id, name: payment_methods.name, isActive: payment_methods.is_active })
      .from(payment_methods)
      .where(eq(payment_methods.organization_id, orgOf(user)))
      .orderBy(asc(payment_methods.sort_order), asc(payment_methods.name));
  }

  /** Memberships with money still owed, by member name, code or invoice number. */
  openMemberships(user: UserResponseDto, search?: string, memberId?: string): Promise<OpenMembership[]> {
    const scope = scopeOf(user);
    const like = likeOf(search);
    return this.db
      .select({
        id: s.id,
        invoiceNumber: s.invoice_number,
        memberName,
        memberCode: members.member_code,
        planName: s.plan_name,
        owed: sql<string>`(${s.total_amount} - ${paidSql})::numeric(12,2)::text`,
      })
      .from(s)
      .innerJoin(members, eq(members.id, s.member_id))
      .where(
        and(
          eq(s.organization_id, orgOf(user)),
          memberWhere(scope),
          branchWhere(scope, s.branch_id),
          sql`${s.status} <> 'CANCELLED'`,
          sql`${s.total_amount} > ${paidSql}`,
          memberId ? eq(s.member_id, memberId) : undefined,
          like ? or(ilike(memberName, like), ilike(members.member_code, like), ilike(s.invoice_number, like)) : undefined
        )
      )
      .orderBy(desc(s.start_date))
      .limit(OPEN_LIMIT);
  }

  private async assertMethod(tx: DbOrTx, org: string, methodId: string, current?: string) {
    const [m] = await tx
      .select({ isActive: payment_methods.is_active })
      .from(payment_methods)
      .where(and(eq(payment_methods.id, methodId), eq(payment_methods.organization_id, org)));
    // A payment already made with a method that is now switched off can keep it.
    if (!m || (!m.isActive && methodId !== current)) throw new NotFoundException("Payment method not found.");
  }

  /** The membership, locked so two payments at once cannot take more than is owed. */
  private async lockedMembership(tx: DbOrTx, user: UserResponseDto, id: string) {
    const scope = scopeOf(user);
    const [row] = await tx
      .select({
        id: s.id,
        memberId: s.member_id,
        branchId: s.branch_id,
        status: s.status,
        total: s.total_amount,
        invoiceNumber: s.invoice_number,
      })
      .from(s)
      .innerJoin(members, eq(members.id, s.member_id))
      .where(and(eq(s.id, id), eq(s.organization_id, orgOf(user)), memberWhere(scope), branchWhere(scope, s.branch_id)))
      .for("update", { of: s });
    if (!row) throw new NotFoundException("Membership not found.");
    assertBranchesWritable(scope, row.branchId);
    return row;
  }

  private async owedCents(tx: DbOrTx, subscriptionId: string, total: string, exceptPaymentId?: string) {
    const [row] = await tx
      .select({ paid: sql<string>`COALESCE(SUM(${p.amount}), 0)::text` })
      .from(p)
      .where(
        and(
          eq(p.subscription_id, subscriptionId),
          sql`${p.voided_at} IS NULL`,
          exceptPaymentId ? sql`${p.id} <> ${exceptPaymentId}` : undefined
        )
      );
    return toCents(total) - toCents(row?.paid ?? 0);
  }

  private amountCents(amount: string, owed: number | null) {
    const cents = toCents(amount);
    if (cents <= 0) throw new BadRequestException("A payment is more than zero.");
    if (owed !== null && cents > owed) throw new BadRequestException(`The payment is more than what is owed (${fromCents(owed)}).`);
    return cents;
  }

  /** The moment to store for a chosen day: now for today, else noon on that day in the company's zone. */
  private paidAt(paidOn: string | undefined, tz: string, today: string) {
    if (!paidOn || paidOn === today) return new Date();
    if (paidOn > today) throw new BadRequestException("A payment cannot be dated in the future.");
    return sql`(${paidOn}::date + time '12:00') AT TIME ZONE ${tz}`;
  }

  async create(user: UserResponseDto, dto: CreatePaymentDto) {
    const org = orgOf(user);
    const { tz, today } = await this.company(org);
    await this.db.transaction(async (tx) => {
      const sub = await this.lockedMembership(tx, user, dto.subscriptionId);
      if (sub.status === "CANCELLED") throw new BadRequestException("A cancelled membership takes no payments.");
      const cents = this.amountCents(dto.amount, await this.owedCents(tx, sub.id, sub.total));
      await this.assertMethod(tx, org, dto.paymentMethodId);
      const [row] = await tx
        .insert(p)
        .values({
          organization_id: org,
          branch_id: sub.branchId,
          member_id: sub.memberId,
          subscription_id: sub.id,
          payment_method_id: dto.paymentMethodId,
          amount: fromCents(cents),
          paid_at: this.paidAt(dto.paidOn, tz, today),
          reference: dto.reference || null,
          notes: dto.notes || null,
          received_by_user_id: user.id,
        })
        .returning({ id: p.id });
      await writeAudit(tx, auditLine(user, "PAYMENT_ADDED", "payments", row.id, { invoice: sub.invoiceNumber }));
    });
    return { message: "Payment saved." };
  }

  /** A payment within the person's reach that has not been deleted. */
  private async editable(tx: DbOrTx, user: UserResponseDto, id: string) {
    const scope = scopeOf(user);
    const [row] = await tx
      .select({
        subscriptionId: p.subscription_id,
        methodId: p.payment_method_id,
        branchId: p.branch_id,
        voidedAt: p.voided_at,
        paidAt: p.paid_at,
      })
      .from(p)
      .leftJoin(members, eq(members.id, p.member_id))
      .where(and(eq(p.id, id), eq(p.organization_id, orgOf(user)), memberWhere(scope), branchWhere(scope, p.branch_id)))
      .for("update", { of: p });
    if (!row) throw new NotFoundException("Payment not found.");
    assertBranchesWritable(scope, row.branchId);
    if (row.voidedAt) throw new BadRequestException("This payment was deleted.");
    return row;
  }

  async update(user: UserResponseDto, id: string, dto: UpdatePaymentDto) {
    const org = orgOf(user);
    const { tz, today } = await this.company(org);
    await this.db.transaction(async (tx) => {
      const payment = await this.editable(tx, user, id);
      let owed: number | null = null;
      if (payment.subscriptionId) {
        const sub = await this.lockedMembership(tx, user, payment.subscriptionId);
        owed = await this.owedCents(tx, sub.id, sub.total, id);
      }
      const cents = this.amountCents(dto.amount, owed);
      await this.assertMethod(tx, org, dto.paymentMethodId, payment.methodId);
      // The time of day is kept unless the day itself changes.
      const keepTime = !dto.paidOn || dto.paidOn === localDateOf(payment.paidAt, tz);
      await tx
        .update(p)
        .set({
          payment_method_id: dto.paymentMethodId,
          amount: fromCents(cents),
          ...(keepTime ? {} : { paid_at: this.paidAt(dto.paidOn, tz, today) }),
          reference: dto.reference || null,
          notes: dto.notes || null,
        })
        .where(eq(p.id, id));
      await writeAudit(tx, auditLine(user, "PAYMENT_CHANGED", "payments", id));
    });
    return { message: "Payment saved." };
  }

  /** Deleting keeps the line, marked with the reason, so the money trail stays complete. */
  async remove(user: UserResponseDto, id: string, reason: string) {
    await this.db.transaction(async (tx) => {
      await this.editable(tx, user, id);
      await tx.update(p).set({ voided_at: new Date(), void_reason: reason }).where(eq(p.id, id));
      await writeAudit(tx, auditLine(user, "PAYMENT_DELETED", "payments", id));
    });
    return { message: "Payment deleted." };
  }

  static readonly EXPORT_COLUMNS: ReportColumn[] = [
    { key: "paidOn", label: "Date", type: "date" },
    { key: "invoiceNumber", label: "Invoice", type: "text" },
    { key: "memberCode", label: "Member code", type: "text" },
    { key: "memberName", label: "Member", type: "text" },
    { key: "planName", label: "Plan", type: "text" },
    { key: "method", label: "Method", type: "text" },
    { key: "reference", label: "Reference", type: "text" },
    { key: "branchName", label: "Branch", type: "text" },
    { key: "receivedBy", label: "Received by", type: "text" },
    { key: "amount", label: "Amount", type: "number" },
  ];

  /** Payments for a file, with the list's filters. Deleted ones are left out so the sum is right. */
  async exportRows(user: UserResponseDto, q: PaymentFiltersDto, pdf: boolean) {
    const { tz, currency } = await this.company(orgOf(user));
    const filters = { ...q, voided: false };
    const limit = pdf ? MAX_PDF_ROWS : MAX_EXPORT_ROWS;
    const [items, totals] = await Promise.all([this.rows(user, tz, filters, limit + 1, 0), this.totals(user, tz, filters)]);
    const rows: ReportRow[] = items.slice(0, limit).map((r) => ({
      paidOn: r.paidOn,
      invoiceNumber: r.invoiceNumber,
      memberCode: r.memberCode,
      memberName: r.memberName,
      planName: r.planName,
      method: r.method,
      reference: r.reference,
      branchName: r.branchName,
      receivedBy: r.receivedBy,
      amount: Number(r.amount),
    }));
    return { rows, totals, currency, truncated: items.length > limit };
  }
}
