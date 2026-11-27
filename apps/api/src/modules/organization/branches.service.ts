import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import {
  organizations,
  branches,
  users,
  employees,
  eq,
  and,
  ne,
  sql,
} from "@biometric/db";
import { FULL_SCOPE, type ResolvedScope } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { branchWhere } from "../../common/scope/scope-filter";
import { CreateBranchDto, UpdateBranchLocationDto } from "./dto";
import { assertPasswordAllowed } from "../../common/utils/password-policy";

@Injectable()
export class BranchesService {
  constructor(private readonly databaseService: DatabaseService) {}

  // =========================================================================
  // 1. BRANCHES (Area A: Branch Name, Username, Password, Timezone Copy, Tx)
  // =========================================================================
  async createBranch(organizationId: string, dto: CreateBranchDto) {
    return this.databaseService.db.transaction(async (tx) => {
      // 1. Row Lock on Company under transaction to strictly enforce max_branches plan limit
      const [org] = await tx
        .select({
          id: organizations.id,
          defaultTimezone: organizations.default_timezone,
          maxBranches: organizations.max_branches,
        })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .for("update");

      if (!org) {
        throw new NotFoundException("Organization context not found");
      }

      // Check current active branch count against company plan quota
      const [activeBranches] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(branches)
        .where(
          and(
            eq(branches.organization_id, organizationId),
            eq(branches.is_active, true)
          )
        );

      if (org.maxBranches && activeBranches.count >= org.maxBranches) {
        throw new BadRequestException(
          `Company branch limit of ${org.maxBranches} reached for your subscription plan. Contact Super Admin to upgrade.`
        );
      }

      // Safety Rule: Branch name unique per company
      const [existingBranch] = await tx
        .select({ id: branches.id })
        .from(branches)
        .where(
          and(
            eq(branches.organization_id, organizationId),
            sql`lower(${branches.name}) = lower(${dto.name.trim()})`
          )
        )
        .limit(1);

      if (existingBranch) {
        throw new ConflictException(
          `A branch named "${dto.name.trim()}" already exists in your organization.`
        );
      }

      // Safety Rule: Check username collision within this company
      const [existingUser] = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.organization_id, organizationId),
            sql`lower(${users.username}) = lower(${dto.username.trim()})`
          )
        )
        .limit(1);

      if (existingUser) {
        throw new ConflictException(
          `Username "${dto.username.trim()}" is already assigned to a user in this organization.`
        );
      }

      await assertPasswordAllowed(tx, organizationId, dto.password, dto.username);

      // Timezone copied directly from the company
      const [newBranch] = await tx
        .insert(branches)
        .values({
          organization_id: organizationId,
          name: dto.name.trim(),
          timezone: org.defaultTimezone,
          is_active: true,
        })
        .returning();

      // Create its BRANCH_ADMIN login in the same atomic transaction
      const hashedPassword = await bcrypt.hash(dto.password, 10);
      const [newAdmin] = await tx
        .insert(users)
        .values({
          organization_id: organizationId,
          branch_id: newBranch.id,
          username: dto.username.trim(),
          password_hash: hashedPassword,
          role: "BRANCH_ADMIN",
          is_active: true,
        })
        .returning();

      return {
        message: `Branch "${newBranch.name}" created with Branch Admin "${newAdmin.username}".`,
        branch: newBranch,
        admin: {
          id: newAdmin.id,
          username: newAdmin.username,
          role: newAdmin.role,
        },
      };
    });
  }

  /** Branches the person's data access reaches (all of them for Everyone). */
  async getBranches(organizationId: string, scope: ResolvedScope = FULL_SCOPE) {
    const branchList = await this.databaseService.db
      .select({
        id: branches.id,
        name: branches.name,
        timezone: branches.timezone,
        latitude: branches.latitude,
        longitude: branches.longitude,
        geofenceRadiusM: branches.geofence_radius_m,
        allowedIps: branches.allowed_ips,
        isActive: branches.is_active,
        createdAt: branches.created_at,
      })
      .from(branches)
      .where(and(eq(branches.organization_id, organizationId), branchWhere(scope, branches.id)))
      .orderBy(branches.name);

    // Get staff counts per branch
    const staffCounts = await this.databaseService.db
      .select({
        branchId: employees.branch_id,
        count: sql<number>`count(*)::int`,
      })
      .from(employees)
      .where(eq(employees.organization_id, organizationId))
      .groupBy(employees.branch_id);

    const countsMap = new Map<string, number>();
    staffCounts.forEach((s) => countsMap.set(s.branchId, s.count));

    return branchList.map((b) => ({
      ...b,
      employeeCount: countsMap.get(b.id) || 0,
    }));
  }

  /** Branch a department belongs to (used to enforce Branch Admin scope). */

  /** Set or clear the punching area used by web clock-in. */
  async updateLocation(organizationId: string, branchId: string, dto: UpdateBranchLocationDto) {
    if ((dto.latitude === null) !== (dto.longitude === null)) {
      throw new BadRequestException("Set both latitude and longitude, or clear both.");
    }
    const [updated] = await this.databaseService.db
      .update(branches)
      .set({
        latitude: dto.latitude,
        longitude: dto.longitude,
        geofence_radius_m: dto.radiusM,
        allowed_ips: dto.allowedIps ?? [],
        updated_at: new Date(),
      })
      .where(and(eq(branches.id, branchId), eq(branches.organization_id, organizationId)))
      .returning({ name: branches.name });
    if (!updated) throw new NotFoundException("Branch not found in this organization.");
    return { message: `Punching area for ${updated.name} saved.` };
  }

  /** Rename a branch. The time zone is not changed here: it decides how every punch is read. */
  async updateBranch(organizationId: string, branchId: string, dto: { name: string }) {
    const name = dto.name.trim();
    const [clash] = await this.databaseService.db
      .select({ id: branches.id })
      .from(branches)
      .where(and(eq(branches.organization_id, organizationId), sql`lower(${branches.name}) = lower(${name})`, ne(branches.id, branchId)))
      .limit(1);
    if (clash) throw new ConflictException(`A branch named "${name}" already exists.`);
    const [updated] = await this.databaseService.db
      .update(branches)
      .set({ name, updated_at: new Date() })
      .where(and(eq(branches.id, branchId), eq(branches.organization_id, organizationId)))
      .returning({ name: branches.name });
    if (!updated) throw new NotFoundException("Branch not found in this organization.");
    return { message: `Branch renamed to "${updated.name}".` };
  }

  async deactivateBranch(organizationId: string, branchId: string) {
    // Soft delete: switch is_active off
    const [updated] = await this.databaseService.db
      .update(branches)
      .set({ is_active: false, updated_at: new Date() })
      .where(
        and(
          eq(branches.id, branchId),
          eq(branches.organization_id, organizationId)
        )
      )
      .returning();

    if (!updated) {
      throw new NotFoundException("Branch not found in this organization.");
    }

    return { message: `Branch "${updated.name}" deactivated successfully.` };
  }
}
