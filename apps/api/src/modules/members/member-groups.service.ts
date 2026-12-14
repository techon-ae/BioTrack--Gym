import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import {
  members,
  member_groups,
  member_group_members,
  eq,
  and,
  sql,
  inArray,
} from "@biometric/db";
import type { ResolvedScope } from "@biometric/shared";
import { memberWhere } from "../../common/scope/scope-filter";
import { DatabaseService } from "../../database/database.service";
import type { DbOrTx } from "../../common/utils/db-or-tx";
import {
  CreateGroupDto,
  UpdateGroupDto,
} from "./dto";

const NOT_YOUR_PEOPLE = "Some of these people are outside your data access.";
const SHARED_GROUP = "This group has people outside your data access, so you cannot change it.";

@Injectable()
export class MemberGroupsService {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Membership is shared, so someone limited to part of the company may change a group
   * only when everyone in it, before and after, is within their data access.
   */
  private async assertAllInScope(tx: DbOrTx, organizationId: string, scope: ResolvedScope, memberIds: string[], refusal: string) {
    const mine = memberWhere(scope);
    const wanted = [...new Set(memberIds)];
    if (!mine || wanted.length === 0) return;
    const found = await tx
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.organization_id, organizationId), inArray(members.id, wanted), mine));
    if (found.length < wanted.length) throw new ForbiddenException(refusal);
  }

  private async memberIds(tx: DbOrTx, groupId: string) {
    const rows = await tx
      .select({ id: member_group_members.member_id })
      .from(member_group_members)
      .where(eq(member_group_members.member_group_id, groupId));
    return rows.map((r) => r.id);
  }

  // =========================================================================
  // 4. MEMBER GROUPS (Area C)
  // =========================================================================
  async createGroup(organizationId: string, scope: ResolvedScope, dto: CreateGroupDto) {
    return this.databaseService.db.transaction(async (tx) => {
      await this.assertAllInScope(tx, organizationId, scope, dto.memberIds ?? [], NOT_YOUR_PEOPLE);
      // 1. Group name unique per company
      const [existing] = await tx
        .select({ id: member_groups.id })
        .from(member_groups)
        .where(
          and(
            eq(member_groups.organization_id, organizationId),
            eq(member_groups.name, dto.name.trim())
          )
        );

      if (existing) {
        throw new ConflictException(
          `Member group named "${dto.name}" already exists in this company`
        );
      }

      // 2. Insert Group
      const [newGroup] = await tx
        .insert(member_groups)
        .values({
          organization_id: organizationId,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
        })
        .returning();

      // 3. Add members if provided
      if (dto.memberIds && dto.memberIds.length > 0) {
        // Validate all members belong to this organization
        const validMembers = await tx
          .select({ id: members.id })
          .from(members)
          .where(
            and(
              eq(members.organization_id, organizationId),
              inArray(members.id, dto.memberIds)
            )
          );

        if (validMembers.length > 0) {
          await tx.insert(member_group_members).values(
            validMembers.map((m) => ({
              member_group_id: newGroup.id,
              member_id: m.id,
              organization_id: organizationId,
            }))
          );
        }
      }

      return newGroup;
    });
  }

  async updateGroup(
    organizationId: string,
    scope: ResolvedScope,
    groupId: string,
    dto: UpdateGroupDto
  ) {
    return this.databaseService.db.transaction(async (tx) => {
      const [grp] = await tx
        .select()
        .from(member_groups)
        .where(
          and(
            eq(member_groups.id, groupId),
            eq(member_groups.organization_id, organizationId)
          )
        );

      if (!grp) {
        throw new NotFoundException("Member group not found");
      }
      await this.assertAllInScope(tx, organizationId, scope, await this.memberIds(tx, groupId), SHARED_GROUP);
      await this.assertAllInScope(tx, organizationId, scope, dto.memberIds ?? [], NOT_YOUR_PEOPLE);

      if (dto.name && dto.name.trim() !== grp.name) {
        const [conflict] = await tx
          .select({ id: member_groups.id })
          .from(member_groups)
          .where(
            and(
              eq(member_groups.organization_id, organizationId),
              eq(member_groups.name, dto.name.trim())
            )
          );
        if (conflict) {
          throw new ConflictException(
            `Another group named "${dto.name}" already exists`
          );
        }
      }

      const [updatedGroup] = await tx
        .update(member_groups)
        .set({
          name: dto.name !== undefined ? dto.name.trim() : grp.name,
          description:
            dto.description !== undefined ? dto.description?.trim() || null : grp.description,
          updated_at: new Date(),
        })
        .where(eq(member_groups.id, groupId))
        .returning();

      if (dto.memberIds !== undefined) {
        // Replace members.
        await tx
          .delete(member_group_members)
          .where(eq(member_group_members.member_group_id, groupId));

        if (dto.memberIds.length > 0) {
          const validMembers = await tx
            .select({ id: members.id })
            .from(members)
            .where(
              and(
                eq(members.organization_id, organizationId),
                inArray(members.id, dto.memberIds)
              )
            );

          if (validMembers.length > 0) {
            await tx.insert(member_group_members).values(
              validMembers.map((m) => ({
                member_group_id: groupId,
                member_id: m.id,
                organization_id: organizationId,
              }))
            );
          }
        }
      }

      return updatedGroup;
    });
  }

  async deleteGroup(organizationId: string, scope: ResolvedScope, groupId: string) {
    await this.databaseService.db.transaction(async (tx) => {
      const inGroup = await tx
        .select({ id: member_group_members.member_id })
        .from(member_group_members)
        .where(eq(member_group_members.member_group_id, groupId));
      await this.assertAllInScope(tx, organizationId, scope, inGroup.map((m) => m.id), SHARED_GROUP);

      const [deleted] = await tx
        .delete(member_groups)
        .where(
          and(
            eq(member_groups.id, groupId),
            eq(member_groups.organization_id, organizationId)
          )
        )
        .returning();

      if (!deleted) {
        throw new NotFoundException("Member group not found");
      }
    });

    return { message: "Group deleted successfully", id: groupId };
  }

  /** Every group, with only the members this person may see. */
  async getGroups(organizationId: string, scope: ResolvedScope) {
    const groupsList = await this.databaseService.db
      .select({
        id: member_groups.id,
        organizationId: member_groups.organization_id,
        name: member_groups.name,
        description: member_groups.description,
        createdAt: member_groups.created_at,
        updatedAt: member_groups.updated_at,
      })
      .from(member_groups)
      .where(eq(member_groups.organization_id, organizationId))
      .orderBy(sql`${member_groups.name} ASC`);

    // Fetch member details for all groups
    const memberRows = await this.databaseService.db
      .select({
        groupId: member_group_members.member_group_id,
        memberId: members.id,
        memberCode: members.member_code,
        firstName: members.first_name,
        lastName: members.last_name,
      })
      .from(member_group_members)
      .innerJoin(members, eq(member_group_members.member_id, members.id))
      .where(and(eq(member_group_members.organization_id, organizationId), memberWhere(scope)));

    const membersByGroup = new Map<string, typeof memberRows>();
    for (const m of memberRows) {
      const list = membersByGroup.get(m.groupId) || [];
      list.push(m);
      membersByGroup.set(m.groupId, list);
    }

    return groupsList.map((g) => {
      const grpMembers = membersByGroup.get(g.id) || [];
      return {
        ...g,
        memberCount: grpMembers.length,
        members: grpMembers,
      };
    });
  }
}
