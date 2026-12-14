import { Injectable, NotFoundException } from "@nestjs/common";
import {
  and,
  asc,
  branches,
  eq,
  member_subscriptions,
  sql,
  subscription_categories,
  subscription_plans,
} from "@biometric/db";
import { normalizePermittedDays, type DurationUnit } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertCompanyWide, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import type { PlanCategoryDto, PlanDto } from "./dto/setup.dto";
import { auditLine, deleteUnused, orgOf, uniqueName, writeAudit } from "./setup-util";

export interface PlanCategoryItem {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  plansCount: number;
}

export interface PlanItem {
  id: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  categoryName: string | null;
  branchId: string | null;
  branchName: string | null;
  durationValue: number;
  durationUnit: DurationUnit;
  price: string;
  visitLimit: number | null;
  maxStopDays: number;
  permittedDays: number[] | null;
  isActive: boolean;
  membershipsCount: number;
}

/** The plans a gym sells, and the groups they are shown in. Company-wide lists. */
@Injectable()
export class PlansService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  async listCategories(user: UserResponseDto): Promise<PlanCategoryItem[]> {
    const org = orgOf(user);
    return this.db
      .select({
        id: subscription_categories.id,
        name: subscription_categories.name,
        description: subscription_categories.description,
        isActive: subscription_categories.is_active,
        plansCount: sql<number>`(select count(*)::int from ${subscription_plans} p where p.category_id = ${subscription_categories}.id)`,
      })
      .from(subscription_categories)
      .where(eq(subscription_categories.organization_id, org))
      .orderBy(asc(subscription_categories.name));
  }

  async createCategory(user: UserResponseDto, dto: PlanCategoryDto) {
    assertCompanyWide(scopeOf(user), "add plan groups");
    const org = orgOf(user);
    return uniqueName("A plan group named", dto.name, () =>
      this.db.transaction(async (tx) => {
        const [row] = await tx
          .insert(subscription_categories)
          .values({ organization_id: org, name: dto.name, description: dto.description ?? null, is_active: dto.isActive ?? true })
          .returning({ id: subscription_categories.id });
        await writeAudit(tx, auditLine(user, "PLAN_GROUP_CREATED", "subscription_categories", row.id, { name: dto.name }));
        return { id: row.id, message: `Plan group "${dto.name}" added.` };
      })
    );
  }

  async updateCategory(user: UserResponseDto, id: string, dto: PlanCategoryDto) {
    assertCompanyWide(scopeOf(user), "change plan groups");
    const org = orgOf(user);
    return uniqueName("A plan group named", dto.name, () =>
      this.db.transaction(async (tx) => {
        const [row] = await tx
          .update(subscription_categories)
          .set({ name: dto.name, description: dto.description ?? null, is_active: dto.isActive ?? true, updated_at: new Date() })
          .where(and(eq(subscription_categories.id, id), eq(subscription_categories.organization_id, org)))
          .returning({ id: subscription_categories.id });
        if (!row) throw new NotFoundException("Plan group not found.");
        await writeAudit(tx, auditLine(user, "PLAN_GROUP_UPDATED", "subscription_categories", id, { name: dto.name }));
        return { id, message: `Plan group "${dto.name}" saved.` };
      })
    );
  }

  async removeCategory(user: UserResponseDto, id: string) {
    assertCompanyWide(scopeOf(user), "delete plan groups");
    const org = orgOf(user);
    return this.db.transaction(async (tx) => {
      // Plans keep working without a group (the reference is set to null).
      const [row] = await tx
        .delete(subscription_categories)
        .where(and(eq(subscription_categories.id, id), eq(subscription_categories.organization_id, org)))
        .returning({ name: subscription_categories.name });
      if (!row) throw new NotFoundException("Plan group not found.");
      await writeAudit(tx, auditLine(user, "PLAN_GROUP_DELETED", "subscription_categories", id, { name: row.name }));
      return { message: `Plan group "${row.name}" deleted.` };
    });
  }

  async listPlans(user: UserResponseDto): Promise<PlanItem[]> {
    const org = orgOf(user);
    const rows = await this.db
      .select({
        id: subscription_plans.id,
        name: subscription_plans.name,
        description: subscription_plans.description,
        categoryId: subscription_plans.category_id,
        categoryName: subscription_categories.name,
        branchId: subscription_plans.branch_id,
        branchName: branches.name,
        durationValue: subscription_plans.duration_value,
        durationUnit: subscription_plans.duration_unit,
        price: subscription_plans.price,
        visitLimit: subscription_plans.visit_limit,
        maxStopDays: subscription_plans.max_stop_days,
        permittedDays: subscription_plans.permitted_days,
        isActive: subscription_plans.is_active,
        membershipsCount: sql<number>`(select count(*)::int from ${member_subscriptions} s where s.plan_id = ${subscription_plans}.id)`,
      })
      .from(subscription_plans)
      .leftJoin(subscription_categories, eq(subscription_categories.id, subscription_plans.category_id))
      .leftJoin(branches, eq(branches.id, subscription_plans.branch_id))
      .where(eq(subscription_plans.organization_id, org))
      .orderBy(asc(subscription_plans.name));
    return rows;
  }

  /** Category and branch must belong to the same company. */
  private async assertRefs(org: string, dto: PlanDto) {
    if (dto.categoryId) {
      const [c] = await this.db
        .select({ id: subscription_categories.id })
        .from(subscription_categories)
        .where(and(eq(subscription_categories.id, dto.categoryId), eq(subscription_categories.organization_id, org)));
      if (!c) throw new NotFoundException("Plan group not found.");
    }
    if (dto.branchId) {
      const [b] = await this.db
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.id, dto.branchId), eq(branches.organization_id, org)));
      if (!b) throw new NotFoundException("Branch not found.");
    }
  }

  private planValues(dto: PlanDto) {
    return {
      name: dto.name,
      description: dto.description ?? null,
      category_id: dto.categoryId ?? null,
      branch_id: dto.branchId ?? null,
      duration_value: dto.durationValue,
      duration_unit: dto.durationUnit,
      price: dto.price,
      visit_limit: dto.visitLimit ?? null,
      max_stop_days: dto.maxStopDays ?? 0,
      permitted_days: normalizePermittedDays(dto.permittedDays),
      is_active: dto.isActive ?? true,
    };
  }

  async createPlan(user: UserResponseDto, dto: PlanDto) {
    assertCompanyWide(scopeOf(user), "add plans");
    const org = orgOf(user);
    await this.assertRefs(org, dto);
    return uniqueName("A plan named", dto.name, () =>
      this.db.transaction(async (tx) => {
        const [row] = await tx
          .insert(subscription_plans)
          .values({ organization_id: org, ...this.planValues(dto) })
          .returning({ id: subscription_plans.id });
        await writeAudit(tx, auditLine(user, "PLAN_CREATED", "subscription_plans", row.id, { name: dto.name }));
        return { id: row.id, message: `Plan "${dto.name}" added.` };
      })
    );
  }

  /** Changing a plan never changes memberships already sold: they keep their own copy. */
  async updatePlan(user: UserResponseDto, id: string, dto: PlanDto) {
    assertCompanyWide(scopeOf(user), "change plans");
    const org = orgOf(user);
    await this.assertRefs(org, dto);
    return uniqueName("A plan named", dto.name, () =>
      this.db.transaction(async (tx) => {
        const [row] = await tx
          .update(subscription_plans)
          .set({ ...this.planValues(dto), updated_at: new Date() })
          .where(and(eq(subscription_plans.id, id), eq(subscription_plans.organization_id, org)))
          .returning({ id: subscription_plans.id });
        if (!row) throw new NotFoundException("Plan not found.");
        await writeAudit(tx, auditLine(user, "PLAN_UPDATED", "subscription_plans", id, { name: dto.name }));
        return { id, message: `Plan "${dto.name}" saved.` };
      })
    );
  }

  async setPlanActive(user: UserResponseDto, id: string, isActive: boolean) {
    assertCompanyWide(scopeOf(user), "change plans");
    const org = orgOf(user);
    const [row] = await this.db
      .update(subscription_plans)
      .set({ is_active: isActive, updated_at: new Date() })
      .where(and(eq(subscription_plans.id, id), eq(subscription_plans.organization_id, org)))
      .returning({ name: subscription_plans.name });
    if (!row) throw new NotFoundException("Plan not found.");
    await writeAudit(this.db, auditLine(user, isActive ? "PLAN_ACTIVATED" : "PLAN_DEACTIVATED", "subscription_plans", id, { name: row.name }));
    return { message: isActive ? `Plan "${row.name}" is on sale again.` : `Plan "${row.name}" is no longer sold.` };
  }

  async removePlan(user: UserResponseDto, id: string) {
    assertCompanyWide(scopeOf(user), "delete plans");
    const org = orgOf(user);
    return deleteUnused("plan", () =>
      this.db.transaction(async (tx) => {
        const [row] = await tx
          .delete(subscription_plans)
          .where(and(eq(subscription_plans.id, id), eq(subscription_plans.organization_id, org)))
          .returning({ name: subscription_plans.name });
        if (!row) throw new NotFoundException("Plan not found.");
        await writeAudit(tx, auditLine(user, "PLAN_DELETED", "subscription_plans", id, { name: row.name }));
        return { message: `Plan "${row.name}" deleted.` };
      })
    );
  }
}
