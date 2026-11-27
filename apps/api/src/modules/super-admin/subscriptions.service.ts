import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  audit_logs,
  company_subscriptions,
  organizations,
  subscription_plans,
  and,
  asc,
  desc,
  eq,
  sql,
  type CompanySubscriptionRow,
  type SubscriptionPlanRow,
} from "@biometric/db";
import { localDateOf, type BillingPeriod } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { SubscriptionExpiryService } from "./subscription-expiry.service";
import type { CreateSubscriptionDto, PlanDto } from "./dto/subscription.dto";

const toPlan = (row: SubscriptionPlanRow) => ({
  id: row.id,
  name: row.name,
  price: Number(row.price),
  currency: row.currency,
  billingPeriod: row.billing_period as BillingPeriod,
  maxBranches: row.max_branches,
  maxEmployees: row.max_employees,
  maxDevices: row.max_devices,
  isActive: row.is_active,
});

const toSubscription = (row: CompanySubscriptionRow, companyName: string) => ({
  id: row.id,
  companyId: row.organization_id,
  companyName,
  planId: row.plan_id,
  planName: row.plan_name,
  price: Number(row.price),
  currency: row.currency,
  billingPeriod: row.billing_period as BillingPeriod,
  maxBranches: row.max_branches,
  maxEmployees: row.max_employees,
  maxDevices: row.max_devices,
  startsOn: row.starts_on,
  endsOn: row.ends_on,
  note: row.note,
  cancelledAt: row.cancelled_at,
  createdAt: row.created_at,
});

const realDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
};

const planValues = (dto: PlanDto) => ({
  name: dto.name.trim(),
  price: dto.price.toFixed(2),
  currency: dto.currency,
  billing_period: dto.billingPeriod,
  max_branches: dto.maxBranches ?? null,
  max_employees: dto.maxEmployees ?? null,
  max_devices: dto.maxDevices ?? null,
});

const isDuplicate = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
};

/** Plans and company subscriptions, for the Super Admin console. */
@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly expiry: SubscriptionExpiryService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async listPlans() {
    const rows = await this.db.select().from(subscription_plans).orderBy(asc(subscription_plans.name));
    return rows.map(toPlan);
  }

  async createPlan(adminId: string, dto: PlanDto) {
    try {
      const [row] = await this.db.insert(subscription_plans).values(planValues(dto)).returning();
      await this.audit(adminId, null, "PLAN_CREATED", "subscription_plans", row.id, { name: row.name, price: row.price, currency: row.currency });
      return toPlan(row);
    } catch (err) {
      if (isDuplicate(err)) throw new ConflictException(`A plan named "${dto.name.trim()}" already exists.`);
      throw err;
    }
  }

  /** Changes the price list only: subscriptions already made keep their own price and limits. */
  async updatePlan(adminId: string, id: string, dto: PlanDto) {
    try {
      const [row] = await this.db
        .update(subscription_plans)
        .set({ ...planValues(dto), updated_at: new Date() })
        .where(eq(subscription_plans.id, id))
        .returning();
      if (!row) throw new NotFoundException("Plan not found.");
      await this.audit(adminId, null, "PLAN_UPDATED", "subscription_plans", id, { name: row.name, price: row.price, currency: row.currency });
      return toPlan(row);
    } catch (err) {
      if (isDuplicate(err)) throw new ConflictException(`A plan named "${dto.name.trim()}" already exists.`);
      throw err;
    }
  }

  async setPlanActive(adminId: string, id: string, isActive: boolean) {
    const [row] = await this.db
      .update(subscription_plans)
      .set({ is_active: isActive, updated_at: new Date() })
      .where(eq(subscription_plans.id, id))
      .returning();
    if (!row) throw new NotFoundException("Plan not found.");
    await this.audit(adminId, null, "PLAN_UPDATED", "subscription_plans", id, { name: row.name, isActive });
    return toPlan(row);
  }

  async list() {
    const rows = await this.db
      .select({ subscription: company_subscriptions, companyName: organizations.name })
      .from(company_subscriptions)
      .innerJoin(organizations, eq(company_subscriptions.organization_id, organizations.id))
      .orderBy(desc(company_subscriptions.starts_on), desc(company_subscriptions.created_at));
    return rows.map((r) => toSubscription(r.subscription, r.companyName));
  }

  /**
   * Gives a company a plan for a period. Its limits take effect as soon as this is saved, also when the
   * period starts later. Two subscriptions of one company cannot cover the same day. A company suspended
   * because its last subscription ended comes back when this one covers today.
   */
  async create(adminId: string, dto: CreateSubscriptionDto) {
    if (!realDate(dto.startsOn) || !realDate(dto.endsOn)) throw new BadRequestException("Enter real dates.");
    if (dto.endsOn < dto.startsOn) throw new BadRequestException("The end date cannot be before the start date.");

    const created = await this.db.transaction(async (tx) => {
      // The company row is locked, so two people cannot add overlapping subscriptions at once.
      const [company] = await tx
        .select({ id: organizations.id, name: organizations.name, timeZone: organizations.default_timezone })
        .from(organizations)
        .where(eq(organizations.id, dto.companyId))
        .for("update");
      if (!company) throw new NotFoundException("Company not found.");
      // A period already over would suspend the company the moment it is saved.
      if (dto.endsOn < localDateOf(new Date(), company.timeZone || "Asia/Dubai")) {
        throw new BadRequestException("The end date is already past.");
      }
      const [plan] = await tx.select().from(subscription_plans).where(eq(subscription_plans.id, dto.planId));
      if (!plan) throw new NotFoundException("Plan not found.");
      if (!plan.is_active) throw new BadRequestException("This plan is switched off. Choose another one.");

      const [clash] = await tx
        .select({ endsOn: company_subscriptions.ends_on, startsOn: company_subscriptions.starts_on })
        .from(company_subscriptions)
        .where(
          and(
            eq(company_subscriptions.organization_id, company.id),
            sql`${company_subscriptions.cancelled_at} IS NULL`,
            sql`${company_subscriptions.starts_on} <= ${dto.endsOn}::date AND ${company_subscriptions.ends_on} >= ${dto.startsOn}::date`
          )
        )
        .limit(1);
      if (clash) {
        throw new ConflictException(
          `${company.name} already has a subscription from ${clash.startsOn} to ${clash.endsOn}. Start after it, or cancel it first.`
        );
      }

      const [row] = await tx
        .insert(company_subscriptions)
        .values({
          organization_id: company.id,
          plan_id: plan.id,
          plan_name: plan.name,
          price: dto.price === undefined ? plan.price : dto.price.toFixed(2),
          currency: plan.currency,
          billing_period: plan.billing_period,
          max_branches: plan.max_branches,
          max_employees: plan.max_employees,
          max_devices: plan.max_devices,
          starts_on: dto.startsOn,
          ends_on: dto.endsOn,
          note: dto.note?.trim() || null,
          created_by_super_admin_id: adminId,
        })
        .returning();
      await tx
        .update(organizations)
        .set({
          plan_code: plan.name,
          max_branches: plan.max_branches,
          max_employees: plan.max_employees,
          max_devices: plan.max_devices,
          updated_at: new Date(),
        })
        .where(eq(organizations.id, company.id));
      await tx.insert(audit_logs).values({
        super_admin_id: adminId,
        organization_id: company.id,
        action: "SUBSCRIPTION_CREATED",
        entity: "company_subscriptions",
        entity_id: row.id,
        details: { name: plan.name, startDate: row.starts_on, endDate: row.ends_on, price: row.price, currency: row.currency },
      });
      return toSubscription(row, company.name);
    });
    await this.expiry.check(created.companyId);
    return created;
  }

  /** Marks a subscription cancelled. The company's limits stay as they are until a new subscription. */
  async cancel(adminId: string, id: string) {
    const [row] = await this.db
      .update(company_subscriptions)
      .set({ cancelled_at: new Date() })
      .where(and(eq(company_subscriptions.id, id), sql`${company_subscriptions.cancelled_at} IS NULL`))
      .returning();
    if (!row) throw new NotFoundException("This subscription does not exist or is already cancelled.");
    await this.audit(adminId, row.organization_id, "SUBSCRIPTION_CANCELLED", "company_subscriptions", id, {
      name: row.plan_name,
      startDate: row.starts_on,
      endDate: row.ends_on,
    });
    return { message: `The ${row.plan_name} subscription was cancelled.` };
  }

  private audit(adminId: string, organizationId: string | null, action: string, entity: string, entityId: string, details: Record<string, unknown>) {
    return this.db.insert(audit_logs).values({
      super_admin_id: adminId,
      organization_id: organizationId,
      action,
      entity,
      entity_id: entityId,
      details,
    });
  }
}
