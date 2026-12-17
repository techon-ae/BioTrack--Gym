import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { and, asc, branches, eq, member_subscriptions, sql, trainers } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { assertCompanyWide, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import type { TrainerDto } from "./dto/setup.dto";
import { auditLine, deleteUnused, orgOf, uniqueName, writeAudit } from "./setup-util";

export interface TrainerItem {
  id: string;
  name: string;
  mobile: string | null;
  email: string | null;
  branchId: string | null;
  branchName: string | null;
  notes: string | null;
  isActive: boolean;
  membershipsCount: number;
}

/** The coaches a gym names on memberships. Company-wide list; a trainer needs no login. */
@Injectable()
export class TrainersService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  list(user: UserResponseDto): Promise<TrainerItem[]> {
    return this.db
      .select({
        id: trainers.id,
        name: trainers.name,
        mobile: trainers.mobile,
        email: trainers.email,
        branchId: trainers.branch_id,
        branchName: branches.name,
        notes: trainers.notes,
        isActive: trainers.is_active,
        membershipsCount: sql<number>`(select count(*)::int from ${member_subscriptions} s where s.trainer_id = ${trainers}.id)`,
      })
      .from(trainers)
      .leftJoin(branches, eq(branches.id, trainers.branch_id))
      .where(eq(trainers.organization_id, orgOf(user)))
      .orderBy(asc(trainers.name));
  }

  async save(user: UserResponseDto, id: string | null, dto: TrainerDto) {
    assertCompanyWide(scopeOf(user), "change trainers");
    const org = orgOf(user);
    const values = {
      name: dto.name,
      mobile: dto.mobile?.trim() || null,
      email: dto.email?.trim() || null,
      branch_id: dto.branchId || null,
      notes: dto.notes?.trim() || null,
      is_active: dto.isActive ?? true,
    };
    if (values.branch_id) {
      const [b] = await this.db.select({ id: branches.id }).from(branches).where(and(eq(branches.id, values.branch_id), eq(branches.organization_id, org)));
      if (!b) throw new NotFoundException("Branch not found.");
    }
    return uniqueName("A trainer named", dto.name, () =>
      this.db.transaction(async (tx) => {
        let savedId = id;
        if (id) {
          const [row] = await tx
            .update(trainers)
            .set({ ...values, updated_at: new Date() })
            .where(and(eq(trainers.id, id), eq(trainers.organization_id, org)))
            .returning({ id: trainers.id });
          if (!row) throw new NotFoundException("Trainer not found.");
        } else {
          const [row] = await tx.insert(trainers).values({ organization_id: org, ...values }).returning({ id: trainers.id });
          savedId = row.id;
        }
        await writeAudit(tx, auditLine(user, id ? "TRAINER_UPDATED" : "TRAINER_CREATED", "trainers", savedId!, { name: dto.name }));
        return { id: savedId!, message: id ? `"${dto.name}" saved.` : `"${dto.name}" added.` };
      })
    );
  }

  async remove(user: UserResponseDto, id: string) {
    assertCompanyWide(scopeOf(user), "delete trainers");
    const org = orgOf(user);
    return deleteUnused("trainer", () =>
      this.db.transaction(async (tx) => {
        const [used] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(member_subscriptions)
          .where(and(eq(member_subscriptions.trainer_id, id), eq(member_subscriptions.organization_id, org)));
        if (used.n > 0) {
          // The FK would only blank the trainer out of old memberships; keep the history instead.
          throw new ConflictException("This trainer is already used, so it cannot be deleted. Switch it off instead.");
        }
        const [row] = await tx.delete(trainers).where(and(eq(trainers.id, id), eq(trainers.organization_id, org))).returning({ name: trainers.name });
        if (!row) throw new NotFoundException("Trainer not found.");
        await writeAudit(tx, auditLine(user, "TRAINER_DELETED", "trainers", id, { name: row.name }));
        return { message: `"${row.name}" deleted.` };
      })
    );
  }
}
