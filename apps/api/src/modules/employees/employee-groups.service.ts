import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import {
  employees,
  employee_groups,
  employee_group_members,
  rule_sets,
  eq,
  and,
  sql,
  inArray,
} from "@biometric/db";
import type { ResolvedScope } from "@biometric/shared";
import { employeeWhere } from "../../common/scope/scope-filter";
import { DatabaseService } from "../../database/database.service";
import { RECENT_DAYS, RecalcQueueService, type DbOrTx } from "../attendance-queue/recalc-queue.service";
import {
  CreateGroupDto,
  UpdateGroupDto,
} from "./dto";

const NOT_YOUR_PEOPLE = "Some of these people are outside your data access.";
const SHARED_GROUP = "This group has people outside your data access, so you cannot change it.";

@Injectable()
export class EmployeeGroupsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly recalc: RecalcQueueService
  ) {}

  /** Group membership decides group rule sets and group shifts: recalculate those people. */
  private queueMembers(tx: DbOrTx, organizationId: string, employeeIds: string[]) {
    return this.recalc.queueRange(
      tx,
      organizationId,
      { employeeIds: [...new Set(employeeIds)] },
      RECENT_DAYS.from,
      RECENT_DAYS.to
    );
  }

  /**
   * Membership decides shifts and rules, so someone limited to part of the company may change a group
   * only when everyone in it, before and after, is within their data access.
   */
  private async assertAllInScope(tx: DbOrTx, organizationId: string, scope: ResolvedScope, employeeIds: string[], refusal: string) {
    const mine = employeeWhere(scope);
    const wanted = [...new Set(employeeIds)];
    if (!mine || wanted.length === 0) return;
    const found = await tx
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.organization_id, organizationId), inArray(employees.id, wanted), mine));
    if (found.length < wanted.length) throw new ForbiddenException(refusal);
  }

  private async memberIds(tx: DbOrTx, groupId: string) {
    const rows = await tx
      .select({ id: employee_group_members.employee_id })
      .from(employee_group_members)
      .where(eq(employee_group_members.employee_group_id, groupId));
    return rows.map((r) => r.id);
  }

  // =========================================================================
  // 4. EMPLOYEE GROUPS & MEMBERS (Area C)
  // =========================================================================
  async createGroup(organizationId: string, scope: ResolvedScope, dto: CreateGroupDto) {
    return this.databaseService.db.transaction(async (tx) => {
      await this.assertAllInScope(tx, organizationId, scope, dto.memberIds ?? [], NOT_YOUR_PEOPLE);
      // 1. Group name unique per company
      const [existing] = await tx
        .select({ id: employee_groups.id })
        .from(employee_groups)
        .where(
          and(
            eq(employee_groups.organization_id, organizationId),
            eq(employee_groups.name, dto.name.trim())
          )
        );

      if (existing) {
        throw new ConflictException(
          `Employee group named "${dto.name}" already exists in this company`
        );
      }

      // 2. Insert Group
      const [newGroup] = await tx
        .insert(employee_groups)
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
          .select({ id: employees.id })
          .from(employees)
          .where(
            and(
              eq(employees.organization_id, organizationId),
              inArray(employees.id, dto.memberIds)
            )
          );

        if (validMembers.length > 0) {
          await tx.insert(employee_group_members).values(
            validMembers.map((m) => ({
              employee_group_id: newGroup.id,
              employee_id: m.id,
              organization_id: organizationId,
            }))
          );
          await this.queueMembers(tx, organizationId, validMembers.map((m) => m.id));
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
        .from(employee_groups)
        .where(
          and(
            eq(employee_groups.id, groupId),
            eq(employee_groups.organization_id, organizationId)
          )
        );

      if (!grp) {
        throw new NotFoundException("Employee group not found");
      }
      await this.assertAllInScope(tx, organizationId, scope, await this.memberIds(tx, groupId), SHARED_GROUP);
      await this.assertAllInScope(tx, organizationId, scope, dto.memberIds ?? [], NOT_YOUR_PEOPLE);

      if (dto.name && dto.name.trim() !== grp.name) {
        const [conflict] = await tx
          .select({ id: employee_groups.id })
          .from(employee_groups)
          .where(
            and(
              eq(employee_groups.organization_id, organizationId),
              eq(employee_groups.name, dto.name.trim())
            )
          );
        if (conflict) {
          throw new ConflictException(
            `Another group named "${dto.name}" already exists`
          );
        }
      }

      const [updatedGroup] = await tx
        .update(employee_groups)
        .set({
          name: dto.name !== undefined ? dto.name.trim() : grp.name,
          description:
            dto.description !== undefined ? dto.description?.trim() || null : grp.description,
          updated_at: new Date(),
        })
        .where(eq(employee_groups.id, groupId))
        .returning();

      if (dto.memberIds !== undefined) {
        // Replace members. Everyone who was or now is a member is recalculated.
        const before = await tx
          .select({ id: employee_group_members.employee_id })
          .from(employee_group_members)
          .where(eq(employee_group_members.employee_group_id, groupId));
        await this.queueMembers(tx, organizationId, [...before.map((m) => m.id), ...dto.memberIds]);
        await tx
          .delete(employee_group_members)
          .where(eq(employee_group_members.employee_group_id, groupId));

        if (dto.memberIds.length > 0) {
          const validMembers = await tx
            .select({ id: employees.id })
            .from(employees)
            .where(
              and(
                eq(employees.organization_id, organizationId),
                inArray(employees.id, dto.memberIds)
              )
            );

          if (validMembers.length > 0) {
            await tx.insert(employee_group_members).values(
              validMembers.map((m) => ({
                employee_group_id: groupId,
                employee_id: m.id,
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
    if (employeeWhere(scope)) {
      // Deleting takes the group's rule set with it, and rules are company-wide.
      const [anyRuleSet] = await this.databaseService.db
        .select({ id: rule_sets.id })
        .from(rule_sets)
        .where(and(eq(rule_sets.employee_group_id, groupId), eq(rule_sets.organization_id, organizationId)))
        .limit(1);
      if (anyRuleSet) throw new ForbiddenException("This group has a rule set. Only accounts that see the whole company can delete it.");
    }
    // Deleting a group also deletes its rule set (holidays lose the group from their list), so an
    // active rule set must be switched off on the Rules page first.
    const [activeRuleSet] = await this.databaseService.db
      .select({ name: rule_sets.name })
      .from(rule_sets)
      .where(
        and(
          eq(rule_sets.employee_group_id, groupId),
          eq(rule_sets.organization_id, organizationId),
          eq(rule_sets.is_active, true)
        )
      )
      .limit(1);
    if (activeRuleSet) {
      throw new ConflictException(
        `This group has the active rule set "${activeRuleSet.name}". Switch it off on the Rules page before deleting the group.`
      );
    }

    await this.databaseService.db.transaction(async (tx) => {
      // Former members may lose a group shift: recalculate them.
      const members = await tx
        .select({ id: employee_group_members.employee_id })
        .from(employee_group_members)
        .where(eq(employee_group_members.employee_group_id, groupId));
      await this.assertAllInScope(tx, organizationId, scope, members.map((m) => m.id), SHARED_GROUP);

      const [deleted] = await tx
        .delete(employee_groups)
        .where(
          and(
            eq(employee_groups.id, groupId),
            eq(employee_groups.organization_id, organizationId)
          )
        )
        .returning();

      if (!deleted) {
        throw new NotFoundException("Employee group not found");
      }
      await this.queueMembers(tx, organizationId, members.map((m) => m.id));
    });

    return { message: "Group deleted successfully", id: groupId };
  }

  /** Every group, with only the members this person may see. */
  async getGroups(organizationId: string, scope: ResolvedScope) {
    const groupsList = await this.databaseService.db
      .select({
        id: employee_groups.id,
        organizationId: employee_groups.organization_id,
        name: employee_groups.name,
        description: employee_groups.description,
        createdAt: employee_groups.created_at,
        updatedAt: employee_groups.updated_at,
      })
      .from(employee_groups)
      .where(eq(employee_groups.organization_id, organizationId))
      .orderBy(sql`${employee_groups.name} ASC`);

    // Fetch member details for all groups
    const members = await this.databaseService.db
      .select({
        groupId: employee_group_members.employee_group_id,
        employeeId: employees.id,
        employeeCode: employees.employee_code,
        firstName: employees.first_name,
        lastName: employees.last_name,
      })
      .from(employee_group_members)
      .innerJoin(employees, eq(employee_group_members.employee_id, employees.id))
      .where(and(eq(employee_group_members.organization_id, organizationId), employeeWhere(scope)));

    const membersByGroup = new Map<string, typeof members>();
    for (const m of members) {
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
