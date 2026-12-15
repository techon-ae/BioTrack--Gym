import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, areas, asc, branches, devices, doors, eq, sql } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { assertBranchesWritable, branchWhere, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { auditLine, orgOf, uniqueName, writeAudit } from "../gym-setup/setup-util";
import type { AreaDto, AreaListQueryDto } from "./dto/access-control.dto";

export interface AreaItem {
  id: string;
  branchId: string;
  branchName: string;
  name: string;
  description: string | null;
  isActive: boolean;
  doorsCount: number;
  devicesCount: number;
}

/** Areas: zones inside a branch (Main floor, Pool) that group doors and devices. */
@Injectable()
export class AreasService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  list(user: UserResponseDto, q: AreaListQueryDto): Promise<AreaItem[]> {
    return this.db
      .select({
        id: areas.id,
        branchId: areas.branch_id,
        branchName: branches.name,
        name: areas.name,
        description: areas.description,
        isActive: areas.is_active,
        doorsCount: sql<number>`(select count(*)::int from ${doors} d where d.area_id = ${areas}.id)`,
        devicesCount: sql<number>`(select count(*)::int from ${devices} v where v.area_id = ${areas}.id and v.removed_at is null)`,
      })
      .from(areas)
      .innerJoin(branches, eq(branches.id, areas.branch_id))
      .where(and(eq(areas.organization_id, orgOf(user)), branchWhere(scopeOf(user), areas.branch_id), q.branchId ? eq(areas.branch_id, q.branchId) : undefined))
      .orderBy(asc(branches.name), asc(areas.name));
  }

  async save(user: UserResponseDto, id: string | null, dto: AreaDto) {
    const org = orgOf(user);
    assertBranchesWritable(scopeOf(user), dto.branchId);
    const [branch] = await this.db.select({ id: branches.id }).from(branches).where(and(eq(branches.id, dto.branchId), eq(branches.organization_id, org)));
    if (!branch) throw new BadRequestException("Branch not found.");
    const values = { name: dto.name, description: dto.description?.trim() || null, is_active: dto.isActive ?? true };

    return uniqueName("An area named", dto.name, () =>
      this.db.transaction(async (tx) => {
        let savedId = id;
        if (id) {
          const [existing] = await tx.select({ branchId: areas.branch_id }).from(areas).where(and(eq(areas.id, id), eq(areas.organization_id, org)));
          if (!existing) throw new NotFoundException("Area not found.");
          assertBranchesWritable(scopeOf(user), existing.branchId);
          if (existing.branchId !== dto.branchId) throw new BadRequestException("An area stays in its branch. Add a new area for another branch.");
          await tx.update(areas).set({ ...values, updated_at: new Date() }).where(eq(areas.id, id));
        } else {
          const [row] = await tx.insert(areas).values({ organization_id: org, branch_id: dto.branchId, ...values }).returning({ id: areas.id });
          savedId = row.id;
        }
        await writeAudit(tx, auditLine(user, id ? "AREA_UPDATED" : "AREA_CREATED", "areas", savedId!, { name: dto.name }));
        return { id: savedId!, message: id ? `"${dto.name}" saved.` : `"${dto.name}" added.` };
      })
    );
  }

  /** Doors and devices in a deleted area stay, with no area. */
  async remove(user: UserResponseDto, id: string) {
    const org = orgOf(user);
    return this.db.transaction(async (tx) => {
      const [existing] = await tx.select({ branchId: areas.branch_id, name: areas.name }).from(areas).where(and(eq(areas.id, id), eq(areas.organization_id, org)));
      if (!existing) throw new NotFoundException("Area not found.");
      assertBranchesWritable(scopeOf(user), existing.branchId);
      await tx.delete(areas).where(eq(areas.id, id));
      await writeAudit(tx, auditLine(user, "AREA_DELETED", "areas", id, { name: existing.name }));
      return { id, message: `"${existing.name}" deleted. Its doors and devices now have no area.` };
    });
  }
}
