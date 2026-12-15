import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  access_timezones,
  and,
  asc,
  branches,
  doors,
  eq,
  inArray,
  member_subscriptions,
  sql,
  subscription_categories,
  subscription_plan_doors,
  subscription_plans,
} from "@biometric/db";
import type { DbOrTx } from "../../common/utils/db-or-tx";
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
  accessTimezoneId: string | null;
  accessTimezoneName: string | null;
  /** Doors the plan opens; empty = every door of its branch. */
  doorIds: string[];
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
        accessTimezoneId: subscription_plans.access_timezone_id,
        accessTimezoneName: access_timezones.name,
        isActive: subscription_plans.is_active,
        membershipsCount: sql<number>`(select count(*)::int from ${member_subscriptions} s where s.plan_id = ${subscription_plans}.id)`,
      })
      .from(subscription_plans)
      .leftJoin(subscription_categories, eq(subscription_categories.id, subscription_plans.category_id))
      .leftJoin(branches, eq(branches.id, subscription_plans.branch_id))
      .leftJoin(access_timezones, eq(access_timezones.id, subscription_plans.access_timezone_id))
      .where(eq(subscription_plans.organization_id, org))
      .orderBy(asc(subscription_plans.name));

    const planDoors = await this.db
      .select({ planId: subscription_plan_doors.plan_id, doorId: subscription_plan_doors.door_id })
      .from(subscription_plan_doors)
      .where(eq(subscription_plan_doors.organization_id, org));
    const doorsOf = new Map<string, string[]>();
    for (const d of planDoors) doorsOf.set(d.planId, [...(doorsOf.get(d.planId) ?? []), d.doorId]);
    return rows.map((r) => ({ ...r, doorIds: doorsOf.get(r.id) ?? [] }));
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
    if (dto.accessTimezoneId) {
      const [t] = await this.db
        .select({ id: access_timezones.id })
        .from(access_timezones)
        .where(and(eq(access_timezones.id, dto.accessTimezoneId), eq(access_timezones.organization_id, org)));
      if (!t) throw new NotFoundException("Access hours not found.");
    }
    if (dto.doorIds?.length) {
      const ids = [...new Set(dto.doorIds)];
      const found = await this.db
        .select({ id: doors.id, branchId: doors.branch_id })
        .from(doors)
        .where(and(inArray(doors.id, ids), eq(doors.organization_id, org)));
      if (found.length !== ids.length) throw new NotFoundException("A door was not found.");
      if (dto.branchId && found.some((d) => d.branchId !== dto.branchId)) {
        throw new BadRequestException("A door is in another branch than the plan.");
      }
    }
  }

  /** Replaces the doors a plan opens. An empty list means every door of its branch. */
  private async setPlanDoors(tx: DbOrTx, org: string, planId: string, doorIds: string[] | undefined) {
    if (doorIds === undefined) return;
    await tx.delete(subscription_plan_doors).where(eq(subscription_plan_doors.plan_id, planId));
    const ids = [...new Set(doorIds)];
    if (ids.length) await tx.insert(subscription_plan_doors).values(ids.map((doorId) => ({ organization_id: org, plan_id: planId, door_id: doorId })));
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
      access_timezone_id: dto.accessTimezoneId ?? null,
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
        await this.setPlanDoors(tx, org, row.id, dto.doorIds);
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
        await this.setPlanDoors(tx, org, id, dto.doorIds);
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
