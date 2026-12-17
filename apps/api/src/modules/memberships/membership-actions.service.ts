import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import {
  and,
  discounts,
  eq,
  member_subscription_events,
  member_subscriptions as s,
  members,
  payment_methods,
  trainers,
  payments,
  sql,
  subscription_plans,
  users,
} from "@biometric/db";
import {
  activation,

  discountCents,
  discountUsable,
  fromCents,
  hasPermission,
  membershipInvoiceNumber,
  normalizePermittedDays,
  planEndDate,
  renewalStart,
  Role,
  stopProblem,
  toCents,
  type SubscriptionStatus,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import type { DbOrTx } from "../../common/utils/db-or-tx";
import { assertBranchesWritable, memberWhere, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { auditLine, orgOf, writeAudit } from "../gym-setup/setup-util";
import type { CancelMembershipDto, CreateMembershipDto, PaymentInputDto, ReasonDto, RenewMembershipDto, UpdateMembershipDto } from "./dto/memberships.dto";
import { MembershipsService } from "./memberships.service";
import { loadGymRules } from "../gym-settings/gym-rules";

type Terms = Pick<CreateMembershipDto, "trainerId" | "price" | "discountId" | "extraDiscount" | "permittedDays" | "notes">;

interface Plan {
  id: string;
  name: string;
  branchId: string | null;
  durationValue: number;
  durationUnit: "DAY" | "WEEK" | "MONTH" | "YEAR";
  price: string;
  visitLimit: number | null;
  maxStopDays: number;
  permittedDays: number[] | null;
  isActive: boolean;
}

/** Selling and changing memberships. Every change is one transaction with a history line. */
@Injectable()
export class MembershipActionsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly memberships: MembershipsService
  ) {}

  private get db() {
    return this.database.db;
  }

  private async member(tx: DbOrTx, user: UserResponseDto, memberId: string) {
    const [m] = await tx
      .select({ id: members.id, branchId: members.branch_id, status: members.status })
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.organization_id, orgOf(user)), memberWhere(scopeOf(user))));
    if (!m) throw new NotFoundException("Member not found.");
    if (m.status === "TERMINATED") throw new BadRequestException("This member has left. Reactivate them first.");
    return m;
  }

  private async plan(tx: DbOrTx, org: string, planId: string): Promise<Plan> {
    const [p] = await tx
      .select({
        id: subscription_plans.id,
        name: subscription_plans.name,
        branchId: subscription_plans.branch_id,
        durationValue: subscription_plans.duration_value,
        durationUnit: subscription_plans.duration_unit,
        price: subscription_plans.price,
        visitLimit: subscription_plans.visit_limit,
        maxStopDays: subscription_plans.max_stop_days,
        permittedDays: subscription_plans.permitted_days,
        isActive: subscription_plans.is_active,
      })
      .from(subscription_plans)
      .where(and(eq(subscription_plans.id, planId), eq(subscription_plans.organization_id, org)));
    if (!p) throw new NotFoundException("Plan not found.");
    return p;
  }

  private async assertTrainer(tx: DbOrTx, org: string, trainerId: string | null | undefined) {
    if (!trainerId) return;
    const [t] = await tx
      .select({ id: trainers.id })
      .from(trainers)
      .where(and(eq(trainers.id, trainerId), eq(trainers.organization_id, org), eq(trainers.is_active, true)));
    if (!t) throw new NotFoundException("Trainer not found.");
  }

  /** Price, discount and final price in cents. A discount must be usable today. */
  private async pricing(tx: DbOrTx, org: string, today: string, plan: Plan, terms: Terms, keepDiscountId?: string | null) {
    const priceCents = toCents(terms.price ?? plan.price);
    let discountId: string | null = terms.discountId ?? null;
    let off = 0;
    if (discountId) {
      const [d] = await tx
        .select({ type: discounts.type, value: discounts.value, isActive: discounts.is_active, appliesTo: discounts.applies_to, validFrom: discounts.valid_from, validUntil: discounts.valid_until })
        .from(discounts)
        .where(and(eq(discounts.id, discountId), eq(discounts.organization_id, org)));
      if (!d) throw new NotFoundException("Discount not found.");
      // A discount already on the membership stays valid when it is edited later.
      if (discountId !== keepDiscountId && !discountUsable(d, today)) throw new BadRequestException("This discount cannot be used today.");
      off = discountCents(priceCents, d);
    } else {
      discountId = null;
    }
    off += toCents(terms.extraDiscount ?? 0);
    if (off > priceCents) throw new BadRequestException("The discount is more than the price.");
    return { price: fromCents(priceCents), discountId, discountAmount: fromCents(off), total: fromCents(priceCents - off), totalCents: priceCents - off };
  }

  private async nextInvoiceNumber(tx: DbOrTx, org: string) {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`membership-invoice:${org}`}))`);
    const [row] = await tx
      .select({ n: sql<number>`COALESCE(MAX(NULLIF(regexp_replace(${s.invoice_number}, '\\D', '', 'g'), '')::bigint), 0)::int` })
      .from(s)
      .where(eq(s.organization_id, org));
    return membershipInvoiceNumber((row?.n ?? 0) + 1);
  }

  private async addPayment(tx: DbOrTx, user: UserResponseDto, sub: { id: string; memberId: string; branchId: string }, payment: PaymentInputDto, owedCents: number) {
    const org = orgOf(user);
    const amount = toCents(payment.amount);
    if (amount <= 0) throw new BadRequestException("A payment is more than zero.");
    if (amount > owedCents) throw new BadRequestException(`The payment is more than what is owed (${fromCents(owedCents)}).`);
    const [m] = await tx
      .select({ id: payment_methods.id, isActive: payment_methods.is_active })
      .from(payment_methods)
      .where(and(eq(payment_methods.id, payment.paymentMethodId), eq(payment_methods.organization_id, org)));
    if (!m || !m.isActive) throw new NotFoundException("Payment method not found.");
    await tx.insert(payments).values({
      organization_id: org,
      branch_id: sub.branchId,
      member_id: sub.memberId,
      subscription_id: sub.id,
      payment_method_id: m.id,
      amount: fromCents(amount),
      reference: payment.reference || null,
      received_by_user_id: user.id,
    });
    // What is still owed keeps the promised day (the new one, else the old one); nothing owed clears it.
    const left = owedCents - amount;
    const dueChange = left > 0 ? (payment.nextDueDate ? { next_due_date: payment.nextDueDate } : null) : { next_due_date: null };
    // A part payment with no new promised day changes nothing on the membership.
    if (dueChange) await tx.update(s).set(dueChange).where(eq(s.id, sub.id));
  }

  /** Sell a plan (a new membership or a renewal). */
  private async sell(
    tx: DbOrTx,
    user: UserResponseDto,
    today: string,
    input: Terms & { memberId: string; planId: string; branchId?: string; startDate: string; endDate?: string; payment?: PaymentInputDto; renewedFromId?: string; nextDueDate?: string }
  ) {
    const org = orgOf(user);
    const member = await this.member(tx, user, input.memberId);
    const plan = await this.plan(tx, org, input.planId);
    if (!plan.isActive) throw new BadRequestException("This plan is no longer sold.");
    const branchId = input.branchId ?? member.branchId;
    if (plan.branchId && plan.branchId !== branchId) throw new BadRequestException("This plan is sold at another branch.");
    assertBranchesWritable(scopeOf(user), branchId);
    await this.assertTrainer(tx, org, input.trainerId);
    const endDate = input.endDate ?? planEndDate(input.startDate, plan.durationValue, plan.durationUnit);
    if (endDate < input.startDate) throw new BadRequestException("The end date is before the start date.");
    const money = await this.pricing(tx, org, today, plan, input);
    const invoiceNumber = await this.nextInvoiceNumber(tx, org);
    const [row] = await tx
      .insert(s)
      .values({
        organization_id: org,
        member_id: member.id,
        plan_id: plan.id,
        branch_id: branchId,
        plan_name: plan.name,
        invoice_number: invoiceNumber,
        trainer_id: input.trainerId ?? null,
        permitted_days: normalizePermittedDays(input.permittedDays === undefined ? plan.permittedDays : input.permittedDays),
        start_date: input.startDate,
        end_date: endDate,
        status: input.startDate > today ? "PENDING" : "ACTIVE",
        visit_limit: plan.visitLimit,
        price: money.price,
        discount_id: money.discountId,
        discount_amount: money.discountAmount,
        total_amount: money.total,
        max_stop_days: plan.maxStopDays,
        renewed_from_id: input.renewedFromId ?? null,
        notes: input.notes ?? null,
        created_by_user_id: user.id,
      })
      .returning({ id: s.id });
    await tx.insert(member_subscription_events).values({
      organization_id: org,
      subscription_id: row.id,
      event: input.renewedFromId ? "RENEWED" : "CREATED",
      event_date: today,
      new_end_date: endDate,
      user_id: user.id,
    });
    if (input.nextDueDate && money.totalCents > 0) await tx.update(s).set({ next_due_date: input.nextDueDate }).where(eq(s.id, row.id));
    if (input.payment) await this.addPayment(tx, user, { id: row.id, memberId: member.id, branchId }, input.payment, money.totalCents);
    await writeAudit(tx, auditLine(user, input.renewedFromId ? "MEMBERSHIP_RENEWED" : "MEMBERSHIP_CREATED", "member_subscriptions", row.id, { invoice: invoiceNumber, plan: plan.name }));
    return { id: row.id, invoiceNumber };
  }

  async create(user: UserResponseDto, dto: CreateMembershipDto) {
    const today = await this.memberships.today(orgOf(user));
    const saved = await this.db.transaction((tx) => this.sell(tx, user, today, dto));
    return { ...saved, message: `Membership ${saved.invoiceNumber} saved.` };
  }

  /** The saved membership, locked for the change. Out of the person's reach = 404. */
  private async locked(tx: DbOrTx, user: UserResponseDto, id: string) {
    await this.memberships.row(user, id);
    const [row] = await tx
      .select({
        id: s.id,
        memberId: s.member_id,
        planId: s.plan_id,
        branchId: s.branch_id,
        status: s.status,
        startDate: s.start_date,
        endDate: s.end_date,
        stoppedOn: s.stopped_on,
        stopDaysUsed: s.stop_days_used,
        maxStopDays: s.max_stop_days,
        discountId: s.discount_id,
        trainerId: s.trainer_id,
        permittedDays: s.permitted_days,
        invoiceNumber: s.invoice_number,
        createdAt: s.created_at,
      })
      .from(s)
      .where(and(eq(s.id, id), eq(s.organization_id, orgOf(user))))
      .for("update");
    if (!row) throw new NotFoundException("Membership not found.");
    assertBranchesWritable(scopeOf(user), row.branchId);
    return row;
  }

  /** Staff (not the Company Admin) may change or cancel a membership only for the days the gym settings allow after the sale. */
  private async assertStaffMayChange(tx: DbOrTx, user: UserResponseDto, sub: { createdAt: Date }) {
    if (user.role === Role.COMPANY_ADMIN) return;
    const { employeeEditDays } = await loadGymRules(tx, orgOf(user));
    if (employeeEditDays === null) return;
    const ageDays = (Date.now() - sub.createdAt.getTime()) / 86_400_000;
    if (ageDays > employeeEditDays) {
      throw new ForbiddenException(`Staff can change or cancel a membership only within ${employeeEditDays} day(s) of the sale. Ask a Company Admin.`);
    }
  }

  private async paidCents(tx: DbOrTx, id: string) {
    const [p] = await tx
      .select({ paid: sql<string>`COALESCE(SUM(${payments.amount}), 0)::text` })
      .from(payments)
      .where(and(eq(payments.subscription_id, id), sql`${payments.voided_at} IS NULL`));
    return toCents(p?.paid ?? 0);
  }

  private event(tx: DbOrTx, user: UserResponseDto, id: string, event: "STOPPED" | "ACTIVATED" | "CANCELLED", today: string, oldEnd: string, newEnd: string, reason?: string) {
    return tx.insert(member_subscription_events).values({
      organization_id: orgOf(user),
      subscription_id: id,
      event,
      event_date: today,
      old_end_date: oldEnd,
      new_end_date: newEnd,
      reason: reason || null,
      user_id: user.id,
    });
  }

  async update(user: UserResponseDto, id: string, dto: UpdateMembershipDto) {
    const org = orgOf(user);
    const today = await this.memberships.today(org);
    await this.db.transaction(async (tx) => {
      const sub = await this.locked(tx, user, id);
      if (sub.status === "CANCELLED") throw new BadRequestException("A cancelled membership cannot be changed.");
      await this.assertStaffMayChange(tx, user, sub);
      if (dto.endDate < dto.startDate) throw new BadRequestException("The end date is before the start date.");
      await this.assertTrainer(tx, org, dto.trainerId);
      const plan = await this.plan(tx, org, sub.planId);
      const money = await this.pricing(tx, org, today, plan, dto, sub.discountId);
      if ((await this.paidCents(tx, id)) > money.totalCents) throw new BadRequestException("More has been paid than the new final price.");
      const stored: SubscriptionStatus = sub.status === "STOPPED" ? "STOPPED" : dto.startDate > today ? "PENDING" : "ACTIVE";
      await tx
        .update(s)
        .set({
          start_date: dto.startDate,
          end_date: dto.endDate,
          status: stored,
          trainer_id: dto.trainerId ?? null,
          permitted_days: dto.permittedDays === undefined ? sub.permittedDays : normalizePermittedDays(dto.permittedDays),
          price: money.price,
          discount_id: money.discountId,
          discount_amount: money.discountAmount,
          total_amount: money.total,
          notes: dto.notes ?? null,
          updated_at: new Date(),
        })
        .where(eq(s.id, id));
      await writeAudit(tx, auditLine(user, "MEMBERSHIP_UPDATED", "member_subscriptions", id, { invoice: sub.invoiceNumber }));
    });
    return { id, message: "Membership saved." };
  }

  async stop(user: UserResponseDto, id: string, dto: ReasonDto) {
    const today = await this.memberships.today(orgOf(user));
    await this.db.transaction(async (tx) => {
      const sub = await this.locked(tx, user, id);
      if (!(await loadGymRules(tx, orgOf(user))).allowStop) throw new BadRequestException("Stopping memberships is turned off in the gym settings.");
      const problem = stopProblem(sub, today);
      if (problem) throw new BadRequestException(problem);
      await tx.update(s).set({ status: "STOPPED", stopped_on: today, updated_at: new Date() }).where(eq(s.id, id));
      await this.event(tx, user, id, "STOPPED", today, sub.endDate, sub.endDate, dto.reason);
      await writeAudit(tx, auditLine(user, "MEMBERSHIP_STOPPED", "member_subscriptions", id, { invoice: sub.invoiceNumber }));
    });
    return { id, message: "Membership stopped. The days it stays stopped are added when it is activated." };
  }

  async activate(user: UserResponseDto, id: string, dto: ReasonDto) {
    const today = await this.memberships.today(orgOf(user));
    const result = await this.db.transaction(async (tx) => {
      const sub = await this.locked(tx, user, id);
      if (sub.status !== "STOPPED" || !sub.stoppedOn) throw new BadRequestException("Only a stopped membership can be activated.");
      const a = activation({ endDate: sub.endDate, stoppedOn: sub.stoppedOn, stopDaysUsed: sub.stopDaysUsed, maxStopDays: sub.maxStopDays }, today);
      const status: SubscriptionStatus = sub.startDate > today ? "PENDING" : "ACTIVE";
      await tx
        .update(s)
        .set({ status, stopped_on: null, end_date: a.newEndDate, stop_days_used: a.stopDaysUsed, updated_at: new Date() })
        .where(eq(s.id, id));
      await this.event(tx, user, id, "ACTIVATED", today, sub.endDate, a.newEndDate, dto.reason);
      await writeAudit(tx, auditLine(user, "MEMBERSHIP_ACTIVATED", "member_subscriptions", id, { invoice: sub.invoiceNumber, days: a.stoppedDays }));
      return a;
    });
    return { id, message: `Membership active again. ${result.stoppedDays} day(s) added: it now ends on ${result.newEndDate}.` };
  }

  async renew(user: UserResponseDto, id: string, dto: RenewMembershipDto) {
    const today = await this.memberships.today(orgOf(user));
    const saved = await this.db.transaction(async (tx) => {
      const old = await this.locked(tx, user, id);
      if (old.status === "CANCELLED") throw new BadRequestException("A cancelled membership cannot be renewed.");
      return this.sell(tx, user, today, {
        ...dto,
        memberId: old.memberId,
        planId: dto.planId ?? old.planId,
        branchId: old.branchId,
        startDate: dto.startDate ?? renewalStart(old.endDate, today),
        trainerId: dto.trainerId === undefined ? old.trainerId : dto.trainerId,
        renewedFromId: old.id,
      });
    });
    return { ...saved, message: `Renewed as ${saved.invoiceNumber}.` };
  }

  async cancel(user: UserResponseDto, id: string, dto: CancelMembershipDto) {
    if (dto.refundPayments && !hasPermission(user.permissions?.modules, "payments", "delete")) {
      throw new ForbiddenException("You need the right to delete payments to give the money back. Cancel without it, or ask someone who has it.");
    }
    const today = await this.memberships.today(orgOf(user));
    let refunded = { count: 0, cents: 0 };
    await this.db.transaction(async (tx) => {
      const sub = await this.locked(tx, user, id);
      if (sub.status === "CANCELLED") throw new BadRequestException("This membership is already cancelled.");
      await this.assertStaffMayChange(tx, user, sub);
      await tx.update(s).set({ status: "CANCELLED", stopped_on: null, updated_at: new Date() }).where(eq(s.id, id));
      await this.event(tx, user, id, "CANCELLED", today, sub.endDate, sub.endDate, dto.reason);
      if (dto.refundPayments) {
        // The lines stay, marked with the reason, so the money trail is complete (same as deleting a payment).
        const voided = await tx
          .update(payments)
          .set({ voided_at: new Date(), void_reason: `Membership ${sub.invoiceNumber} cancelled${dto.reason ? `: ${dto.reason}` : ""}`.slice(0, 300) })
          .where(and(eq(payments.subscription_id, id), sql`${payments.voided_at} IS NULL`))
          .returning({ amount: payments.amount });
        refunded = { count: voided.length, cents: voided.reduce((sum, v) => sum + toCents(v.amount), 0) };
      }
      await writeAudit(
        tx,
        auditLine(user, "MEMBERSHIP_CANCELLED", "member_subscriptions", id, { invoice: sub.invoiceNumber, ...(dto.refundPayments ? { paymentsDeleted: refunded.count, amount: fromCents(refunded.cents) } : {}) })
      );
    });
    return {
      id,
      message: refunded.count ? `Membership cancelled. ${refunded.count} payment(s) totalling ${fromCents(refunded.cents)} were deleted: give the money back.` : "Membership cancelled.",
    };
  }

  /** Take (part of) what is still owed. */
  async pay(user: UserResponseDto, id: string, dto: PaymentInputDto) {
    await this.db.transaction(async (tx) => {
      const sub = await this.locked(tx, user, id);
      if (sub.status === "CANCELLED") throw new BadRequestException("A cancelled membership takes no payments.");
      const [t] = await tx.select({ total: s.total_amount }).from(s).where(eq(s.id, id));
      const owed = toCents(t.total) - (await this.paidCents(tx, id));
      await this.addPayment(tx, user, { id, memberId: sub.memberId, branchId: sub.branchId }, dto, owed);
      await writeAudit(tx, auditLine(user, "MEMBERSHIP_PAYMENT_ADDED", "member_subscriptions", id, { invoice: sub.invoiceNumber }));
    });
    return { id, message: "Payment saved." };
  }

}
