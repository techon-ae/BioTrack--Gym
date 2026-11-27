import type { ResolvedScope } from "@biometric/shared";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  rule_sets,
  rule_set_departments,
  rule_set_employees,
  holidays,
  departments,
  branches,
  employee_groups,
  employee_group_members,
  employees,
  audit_logs,
  eq,
  and,
  asc,
  sql,
  inArray,
  type RuleSet,
} from "@biometric/db";
import {
  validateRuleSettings,
  type GroupOverlap,
  type GroupOverlapsResult,
  type RulePersonOption,
  type RuleSetDetail,
  type RuleSetPerson,
  type RuleSetSummary,
  type RuleTargets,
} from "@biometric/shared";
import { employeeWhere } from "../../common/scope/scope-filter";
import { DatabaseService } from "../../database/database.service";
import { RECENT_DAYS, RecalcQueueService, type DbOrTx, type RecalcTarget } from "../attendance-queue/recalc-queue.service";
import type { CreateRuleSetDto, UpdateRuleSetDto } from "./dto";
import { pgError, settingsFromDto, settingsToColumns, toSettings } from "./rules.mapper";

/** Who is making a change: used for the role check and the audit log. */
export interface RulesActor {
  id: string;
  role: string;
  /** Whole-company access is needed to change rules (a rule set can cover several branches). */
  seesEveryone: boolean;
}

const OVERLAP_LIMIT = 200;
const PERSON_OPTIONS_LIMIT = 20;

/** "%term%" for ILIKE, with LIKE wildcards in the term escaped. Null when there is nothing to search. */
const likePattern = (term?: string): string | null => {
  const t = term?.trim();
  return t ? `%${t.replace(/[\\%_]/g, "\\$&")}%` : null;
};

const fullName = (first: string, last: string | null) => [first, last].filter(Boolean).join(" ");

/** Turns a unique-index clash into a message the admin can act on. */
function conflictMessage(constraint: string | undefined, name: string): string | null {
  switch (constraint) {
    case "rule_sets_org_name_idx":
      return `A rule set named "${name}" already exists. Pick a different name.`;
    case "rule_sets_one_global_idx":
      return "This company already has a Global rule set. There can be only one.";
    case "rule_sets_one_per_group_idx":
      return "This group already has a rule set. A group can have only one.";
    case "rule_set_departments_dept_idx":
      return "A selected department is already in another rule set. A department can be in only one.";
    case "rule_set_employees_employee_idx":
      return "A selected person already has personal rules. A person can be in only one personal rule set.";
    default:
      return null;
  }
}

@Injectable()
export class RulesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly recalc: RecalcQueueService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** A rule set can cover several branches, so Branch Admins may read rules but never change them. */
  assertCanWrite(actor: RulesActor): void {
    if (!actor.seesEveryone) {
      throw new ForbiddenException(
        "You can view rules but not change them: a rule set can cover several branches, so changing it needs access to the whole company."
      );
    }
  }

  /**
   * Queue attendance recalculation for everyone a rule set covers: the whole company for
   * Global (everyone without a more specific set falls back to it), the rule set's
   * departments (now, plus extraDepartmentIds it just lost), its group's members, or its
   * people (now, plus extraEmployeeIds it just lost).
   * Without a range, every recent day is queued (cut to the retro window).
   */
  async queueCovered(
    tx: DbOrTx,
    organizationId: string,
    ruleSet: Pick<RuleSet, "id" | "scope" | "employee_group_id">,
    opts: { extraDepartmentIds?: string[]; extraEmployeeIds?: string[]; from?: string; to?: string } = {}
  ): Promise<void> {
    let target: RecalcTarget;
    if (ruleSet.scope === "GLOBAL") target = { all: true };
    else if (ruleSet.scope === "GROUP") target = { groupIds: ruleSet.employee_group_id ? [ruleSet.employee_group_id] : [] };
    else if (ruleSet.scope === "EMPLOYEE") {
      const people = await tx
        .select({ id: rule_set_employees.employee_id })
        .from(rule_set_employees)
        .where(and(eq(rule_set_employees.rule_set_id, ruleSet.id), eq(rule_set_employees.organization_id, organizationId)));
      target = { employeeIds: [...new Set([...people.map((p) => p.id), ...(opts.extraEmployeeIds ?? [])])] };
    } else {
      const links = await tx
        .select({ id: rule_set_departments.department_id })
        .from(rule_set_departments)
        .where(
          and(eq(rule_set_departments.rule_set_id, ruleSet.id), eq(rule_set_departments.organization_id, organizationId))
        );
      target = { departmentIds: [...new Set([...links.map((l) => l.id), ...(opts.extraDepartmentIds ?? [])])] };
    }
    await this.recalc.queueRange(tx, organizationId, target, opts.from ?? RECENT_DAYS.from, opts.to ?? RECENT_DAYS.to);
  }

  /** The rule set row, only if it belongs to this company. */
  async findOwned(organizationId: string, id: string): Promise<RuleSet> {
    const [row] = await this.db
      .select()
      .from(rule_sets)
      .where(and(eq(rule_sets.id, id), eq(rule_sets.organization_id, organizationId)))
      .limit(1);
    if (!row) throw new NotFoundException("Rule set not found.");
    return row;
  }

  async list(organizationId: string, scope?: RuleSet["scope"]): Promise<RuleSetSummary[]> {
    const rows = await this.db
      .select({
        id: rule_sets.id,
        name: rule_sets.name,
        scope: rule_sets.scope,
        isActive: rule_sets.is_active,
        employeeGroupId: rule_sets.employee_group_id,
        employeeGroupName: employee_groups.name,
        createdAt: rule_sets.created_at,
      })
      .from(rule_sets)
      .leftJoin(employee_groups, eq(employee_groups.id, rule_sets.employee_group_id))
      .where(
        and(eq(rule_sets.organization_id, organizationId), scope ? eq(rule_sets.scope, scope) : undefined)
      )
      .orderBy(asc(rule_sets.created_at), asc(rule_sets.id));
    if (rows.length === 0) return [];

    const ids = rows.map((r) => r.id);
    const [deptRows, people, holidayCounts] = await Promise.all([
      this.db
        .select({
          ruleSetId: rule_set_departments.rule_set_id,
          id: departments.id,
          name: departments.name,
          branchId: departments.branch_id,
          branchName: branches.name,
        })
        .from(rule_set_departments)
        .innerJoin(departments, eq(departments.id, rule_set_departments.department_id))
        .leftJoin(branches, eq(branches.id, departments.branch_id))
        .where(
          and(
            eq(rule_set_departments.organization_id, organizationId),
            inArray(rule_set_departments.rule_set_id, ids)
          )
        )
        .orderBy(asc(departments.name)),
      this.peopleOf(organizationId, ids),
      this.db
        .select({ ruleSetId: holidays.rule_set_id, count: sql<number>`count(*)::int` })
        .from(holidays)
        .where(and(eq(holidays.organization_id, organizationId), inArray(holidays.rule_set_id, ids)))
        .groupBy(holidays.rule_set_id),
    ]);

    const countById = new Map(holidayCounts.map((h) => [h.ruleSetId, h.count]));
    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      departments: deptRows
        .filter((d) => d.ruleSetId === r.id)
        .map(({ id, name, branchId, branchName }) => ({ id, name, branchId, branchName })),
      employees: people.get(r.id) ?? [],
      holidayCount: countById.get(r.id) ?? 0,
    }));
  }

  async getOne(organizationId: string, id: string): Promise<RuleSetDetail> {
    const row = await this.findOwned(organizationId, id);
    const [groupRows, deptRows, people, holidayRows] = await Promise.all([
      row.employee_group_id
        ? this.db
            .select({ name: employee_groups.name })
            .from(employee_groups)
            .where(
              and(
                eq(employee_groups.id, row.employee_group_id),
                eq(employee_groups.organization_id, organizationId)
              )
            )
        : Promise.resolve([]),
      this.db
        .select({ id: rule_set_departments.department_id })
        .from(rule_set_departments)
        .where(
          and(
            eq(rule_set_departments.rule_set_id, id),
            eq(rule_set_departments.organization_id, organizationId)
          )
        ),
      this.peopleOf(organizationId, [id]),
      this.db
        .select({
          id: holidays.id,
          name: holidays.name,
          startDate: holidays.start_date,
          endDate: holidays.end_date,
        })
        .from(holidays)
        .where(and(eq(holidays.rule_set_id, id), eq(holidays.organization_id, organizationId)))
        .orderBy(asc(holidays.start_date), asc(holidays.name)),
    ]);

    return {
      id: row.id,
      name: row.name,
      scope: row.scope,
      isActive: row.is_active,
      employeeGroupId: row.employee_group_id,
      employeeGroupName: groupRows[0]?.name ?? null,
      departmentIds: deptRows.map((d) => d.id),
      employees: people.get(id) ?? [],
      holidays: holidayRows,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      ...toSettings(row),
    };
  }

  /** Departments and groups a rule set can target, and the rule set already holding each. */
  async targets(organizationId: string): Promise<RuleTargets> {
    const [deptRows, groupRows] = await Promise.all([
      this.db
        .select({
          id: departments.id,
          name: departments.name,
          branchId: departments.branch_id,
          branchName: branches.name,
          ruleSetId: rule_sets.id,
          ruleSetName: rule_sets.name,
        })
        .from(departments)
        .leftJoin(branches, eq(branches.id, departments.branch_id))
        .leftJoin(rule_set_departments, eq(rule_set_departments.department_id, departments.id))
        .leftJoin(rule_sets, eq(rule_sets.id, rule_set_departments.rule_set_id))
        .where(and(eq(departments.organization_id, organizationId), eq(departments.is_active, true)))
        .orderBy(asc(departments.name), asc(branches.name)),
      this.db
        .select({
          id: employee_groups.id,
          name: employee_groups.name,
          ruleSetId: rule_sets.id,
          ruleSetName: rule_sets.name,
        })
        .from(employee_groups)
        .leftJoin(
          rule_sets,
          and(eq(rule_sets.employee_group_id, employee_groups.id), eq(rule_sets.scope, "GROUP"))
        )
        .where(eq(employee_groups.organization_id, organizationId))
        .orderBy(asc(employee_groups.name)),
    ]);
    return { departments: deptRows, groups: groupRows };
  }

  /** The people each of these personal rule sets covers, by name. */
  private async peopleOf(organizationId: string, ruleSetIds: string[]): Promise<Map<string, RuleSetPerson[]>> {
    const rows = await this.db
      .select({
        ruleSetId: rule_set_employees.rule_set_id,
        id: employees.id,
        first: employees.first_name,
        last: employees.last_name,
        code: employees.employee_code,
        branchName: branches.name,
      })
      .from(rule_set_employees)
      .innerJoin(employees, eq(employees.id, rule_set_employees.employee_id))
      .leftJoin(branches, eq(branches.id, employees.branch_id))
      .where(
        and(eq(rule_set_employees.organization_id, organizationId), inArray(rule_set_employees.rule_set_id, ruleSetIds))
      )
      .orderBy(asc(employees.first_name), asc(employees.employee_code));
    const byRuleSet = new Map<string, RuleSetPerson[]>();
    for (const r of rows) {
      const person = { id: r.id, name: fullName(r.first, r.last), code: r.code, branchName: r.branchName };
      byRuleSet.set(r.ruleSetId, [...(byRuleSet.get(r.ruleSetId) ?? []), person]);
    }
    return byRuleSet;
  }

  /** People for the personal rules picker (not terminated), with the personal rule set already holding each. */
  async personOptions(organizationId: string, scope: ResolvedScope, search?: string): Promise<RulePersonOption[]> {
    const pattern = likePattern(search);
    const rows = await this.db
      .select({
        id: employees.id,
        first: employees.first_name,
        last: employees.last_name,
        code: employees.employee_code,
        branchName: branches.name,
        ruleSetId: rule_sets.id,
        ruleSetName: rule_sets.name,
      })
      .from(employees)
      .leftJoin(branches, eq(branches.id, employees.branch_id))
      .leftJoin(rule_set_employees, eq(rule_set_employees.employee_id, employees.id))
      .leftJoin(rule_sets, eq(rule_sets.id, rule_set_employees.rule_set_id))
      .where(
        and(
          eq(employees.organization_id, organizationId),
          sql`${employees.status} != 'TERMINATED'`,
          employeeWhere(scope),
          pattern
            ? sql`((${employees.first_name} || coalesce(' ' || ${employees.last_name}, '')) ILIKE ${pattern} OR ${employees.employee_code} ILIKE ${pattern})`
            : undefined
        )
      )
      .orderBy(asc(employees.first_name), asc(employees.employee_code))
      .limit(PERSON_OPTIONS_LIMIT);
    return rows.map((r) => ({
      id: r.id,
      name: fullName(r.first, r.last),
      code: r.code,
      branchName: r.branchName,
      ruleSetId: r.ruleSetId,
      ruleSetName: r.ruleSetName,
    }));
  }

  /**
   * Active employees covered by two or more active group rule sets. Only one can
   * apply (the oldest), so the admin is shown who is affected.
   */
  async groupOverlaps(organizationId: string): Promise<GroupOverlapsResult> {
    const rows = await this.db
      .select({
        employeeId: employees.id,
        firstName: employees.first_name,
        lastName: employees.last_name,
        employeeCode: employees.employee_code,
        branchId: employees.branch_id,
        ruleSetId: rule_sets.id,
        ruleSetName: rule_sets.name,
      })
      .from(employee_group_members)
      .innerJoin(
        rule_sets,
        and(
          eq(rule_sets.employee_group_id, employee_group_members.employee_group_id),
          eq(rule_sets.scope, "GROUP"),
          eq(rule_sets.is_active, true)
        )
      )
      .innerJoin(employees, eq(employees.id, employee_group_members.employee_id))
      .where(
        and(
          eq(employee_group_members.organization_id, organizationId),
          eq(employees.status, "ACTIVE")
        )
      )
      .orderBy(asc(employees.first_name), asc(employees.id), asc(rule_sets.created_at), asc(rule_sets.id));

    const byEmployee = new Map<string, GroupOverlap>();
    for (const r of rows) {
      const entry = byEmployee.get(r.employeeId) ?? {
        employeeId: r.employeeId,
        employeeName: [r.firstName, r.lastName].filter(Boolean).join(" "),
        employeeCode: r.employeeCode,
        branchId: r.branchId,
        ruleSets: [],
      };
      entry.ruleSets.push({ id: r.ruleSetId, name: r.ruleSetName });
      byEmployee.set(r.employeeId, entry);
    }
    const overlaps = [...byEmployee.values()].filter((e) => e.ruleSets.length > 1);
    return { total: overlaps.length, items: overlaps.slice(0, OVERLAP_LIMIT) };
  }

  async create(organizationId: string, actor: RulesActor, dto: CreateRuleSetDto): Promise<RuleSetDetail> {
    this.assertCanWrite(actor);
    const settings = this.validSettings(dto);
    const departmentIds = dto.departmentIds ?? [];
    const employeeIds = dto.employeeIds ?? [];
    if (dto.scope !== "EMPLOYEE" && employeeIds.length) {
      throw new BadRequestException("Only personal rule sets have people.");
    }

    if (dto.scope === "DEPARTMENT") {
      if (dto.employeeGroupId) throw new BadRequestException("A department rule set cannot have a group.");
      await this.checkDepartments(organizationId, departmentIds, null);
    } else if (dto.scope === "EMPLOYEE") {
      if (dto.employeeGroupId) throw new BadRequestException("A personal rule set cannot have a group.");
      if (departmentIds.length) throw new BadRequestException("A personal rule set cannot have departments.");
      await this.checkEmployees(organizationId, employeeIds, null);
    } else {
      if (departmentIds.length) throw new BadRequestException("A group rule set cannot have departments.");
      if (!dto.employeeGroupId) throw new BadRequestException("Pick the group this rule set is for.");
      await this.checkGroup(organizationId, dto.employeeGroupId);
    }

    const id = await this.withConflictMessages(dto.name, () =>
      this.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(rule_sets)
          .values({
            organization_id: organizationId,
            scope: dto.scope,
            name: dto.name.trim(),
            employee_group_id: dto.scope === "GROUP" ? dto.employeeGroupId : null,
            ...settingsToColumns(settings),
          })
          .returning({ id: rule_sets.id });
        if (departmentIds.length) {
          await tx.insert(rule_set_departments).values(
            departmentIds.map((departmentId) => ({
              rule_set_id: created.id,
              department_id: departmentId,
              organization_id: organizationId,
            }))
          );
        }
        if (employeeIds.length) {
          await tx.insert(rule_set_employees).values(
            employeeIds.map((employeeId) => ({
              rule_set_id: created.id,
              employee_id: employeeId,
              organization_id: organizationId,
            }))
          );
        }
        await this.queueCovered(tx, organizationId, {
          id: created.id,
          scope: dto.scope,
          employee_group_id: dto.scope === "GROUP" ? (dto.employeeGroupId ?? null) : null,
        });
        await tx.insert(audit_logs).values({
          organization_id: organizationId,
          user_id: actor.id,
          action: "RULE_SET_CREATED",
          entity: "rule_sets",
          entity_id: created.id,
          details: {
            name: dto.name,
            scope: dto.scope,
            departmentIds,
            employeeIds,
            employeeGroupId: dto.employeeGroupId ?? null,
          },
        });
        return created.id;
      })
    );
    return this.getOne(organizationId, id);
  }

  async update(
    organizationId: string,
    actor: RulesActor,
    id: string,
    dto: UpdateRuleSetDto
  ): Promise<RuleSetDetail> {
    this.assertCanWrite(actor);
    const existing = await this.findOwned(organizationId, id);
    const settings = this.validSettings(dto);
    const departmentIds = dto.departmentIds;

    if (existing.scope !== "DEPARTMENT" && departmentIds?.length) {
      throw new BadRequestException("Only department rule sets have departments.");
    }
    if (existing.scope === "DEPARTMENT" && departmentIds) {
      await this.checkDepartments(organizationId, departmentIds, id);
    }
    const employeeIds = dto.employeeIds;
    if (existing.scope !== "EMPLOYEE" && employeeIds?.length) {
      throw new BadRequestException("Only personal rule sets have people.");
    }
    if (existing.scope === "EMPLOYEE" && employeeIds) {
      await this.checkEmployees(organizationId, employeeIds, id);
    }

    await this.withConflictMessages(dto.name, () =>
      this.db.transaction(async (tx) => {
        // Departments and people it covered before the change lose these rules, so they recalculate too.
        const before = await tx
          .select({ id: rule_set_departments.department_id })
          .from(rule_set_departments)
          .where(and(eq(rule_set_departments.rule_set_id, id), eq(rule_set_departments.organization_id, organizationId)));
        const peopleBefore = await tx
          .select({ id: rule_set_employees.employee_id })
          .from(rule_set_employees)
          .where(and(eq(rule_set_employees.rule_set_id, id), eq(rule_set_employees.organization_id, organizationId)));
        await tx
          .update(rule_sets)
          .set({ name: dto.name.trim(), ...settingsToColumns(settings), updated_at: new Date() })
          .where(and(eq(rule_sets.id, id), eq(rule_sets.organization_id, organizationId)));
        if (existing.scope === "DEPARTMENT" && departmentIds) {
          await tx
            .delete(rule_set_departments)
            .where(
              and(
                eq(rule_set_departments.rule_set_id, id),
                eq(rule_set_departments.organization_id, organizationId)
              )
            );
          await tx.insert(rule_set_departments).values(
            departmentIds.map((departmentId) => ({
              rule_set_id: id,
              department_id: departmentId,
              organization_id: organizationId,
            }))
          );
        }
        if (existing.scope === "EMPLOYEE" && employeeIds) {
          await tx
            .delete(rule_set_employees)
            .where(and(eq(rule_set_employees.rule_set_id, id), eq(rule_set_employees.organization_id, organizationId)));
          await tx.insert(rule_set_employees).values(
            employeeIds.map((employeeId) => ({
              rule_set_id: id,
              employee_id: employeeId,
              organization_id: organizationId,
            }))
          );
        }
        await this.queueCovered(tx, organizationId, existing, {
          extraDepartmentIds: before.map((b) => b.id),
          extraEmployeeIds: peopleBefore.map((p) => p.id),
        });
        await tx.insert(audit_logs).values({
          organization_id: organizationId,
          user_id: actor.id,
          action: "RULE_SET_UPDATED",
          entity: "rule_sets",
          entity_id: id,
          details: { ...dto },
        });
      })
    );
    return this.getOne(organizationId, id);
  }

  /** Switch a department, group or personal rule set on or off. Global is always on. */
  async setActive(organizationId: string, actor: RulesActor, id: string, isActive: boolean) {
    this.assertCanWrite(actor);
    const existing = await this.findOwned(organizationId, id);
    if (existing.scope === "GLOBAL") {
      throw new BadRequestException("The Global rule set is always on. Change its settings instead.");
    }
    await this.db.transaction(async (tx) => {
      await tx
        .update(rule_sets)
        .set({ is_active: isActive, updated_at: new Date() })
        .where(and(eq(rule_sets.id, id), eq(rule_sets.organization_id, organizationId)));
      await this.queueCovered(tx, organizationId, existing);
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actor.id,
        action: isActive ? "RULE_SET_SWITCHED_ON" : "RULE_SET_SWITCHED_OFF",
        entity: "rule_sets",
        entity_id: id,
        details: { name: existing.name },
      });
    });
    return { message: isActive ? `${existing.name} is on.` : `${existing.name} is off.`, id, isActive };
  }

  /**
   * Delete a department, group or personal rule set, with its holidays and its list of people.
   * The people it covered go back to the next rule set, and their recent days are recalculated.
   * Days already saved keep their result (they just no longer point at the rule set).
   */
  async remove(organizationId: string, actor: RulesActor, id: string) {
    this.assertCanWrite(actor);
    const existing = await this.findOwned(organizationId, id);
    if (existing.scope === "GLOBAL") {
      throw new BadRequestException("The Global rule set cannot be deleted.");
    }
    await this.db.transaction(async (tx) => {
      // Queue first: the list of people is read from the rule set, which is about to go.
      await this.queueCovered(tx, organizationId, existing);
      await tx.delete(rule_sets).where(and(eq(rule_sets.id, id), eq(rule_sets.organization_id, organizationId)));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actor.id,
        action: "RULE_SET_DELETED",
        entity: "rule_sets",
        entity_id: id,
        details: { name: existing.name, scope: existing.scope },
      });
    });
    return { message: `${existing.name} deleted.`, id };
  }

  /** Request settings that pass the spec's safety rules, or a 400 listing what is wrong. */
  private validSettings(dto: UpdateRuleSetDto) {
    const settings = settingsFromDto(dto);
    const errors = validateRuleSettings(settings);
    if (errors.length) throw new BadRequestException(errors);
    return settings;
  }

  /** Departments must exist in this company and not already be in another rule set. */
  private async checkDepartments(organizationId: string, ids: string[], ruleSetId: string | null) {
    if (ids.length === 0) throw new BadRequestException("Pick at least one department.");
    const found = await this.db
      .select({
        id: departments.id,
        name: departments.name,
        ruleSetId: rule_set_departments.rule_set_id,
        ruleSetName: rule_sets.name,
      })
      .from(departments)
      .leftJoin(rule_set_departments, eq(rule_set_departments.department_id, departments.id))
      .leftJoin(rule_sets, eq(rule_sets.id, rule_set_departments.rule_set_id))
      .where(and(eq(departments.organization_id, organizationId), inArray(departments.id, ids)));
    if (found.length !== ids.length) throw new NotFoundException("One or more departments were not found.");

    const taken = found.filter((d) => d.ruleSetId && d.ruleSetId !== ruleSetId);
    if (taken.length) {
      const list = taken.map((d) => `${d.name} is already in "${d.ruleSetName}".`).join(" ");
      throw new ConflictException(`${list} A department can be in only one department rule set.`);
    }
  }

  /** People must exist in this company and not already have another personal rule set. */
  private async checkEmployees(organizationId: string, ids: string[], ruleSetId: string | null) {
    if (ids.length === 0) throw new BadRequestException("Pick at least one person.");
    const found = await this.db
      .select({
        id: employees.id,
        first: employees.first_name,
        last: employees.last_name,
        ruleSetId: rule_set_employees.rule_set_id,
        ruleSetName: rule_sets.name,
      })
      .from(employees)
      .leftJoin(rule_set_employees, eq(rule_set_employees.employee_id, employees.id))
      .leftJoin(rule_sets, eq(rule_sets.id, rule_set_employees.rule_set_id))
      .where(and(eq(employees.organization_id, organizationId), inArray(employees.id, ids)));
    if (found.length !== ids.length) throw new NotFoundException("One or more people were not found.");

    const taken = found.filter((p) => p.ruleSetId && p.ruleSetId !== ruleSetId);
    if (taken.length) {
      const list = taken.map((p) => `${fullName(p.first, p.last)} already has "${p.ruleSetName}".`).join(" ");
      throw new ConflictException(`${list} A person can be in only one personal rule set.`);
    }
  }

  /** The group must exist in this company and not have a rule set yet. */
  private async checkGroup(organizationId: string, groupId: string) {
    const [group] = await this.db
      .select({ name: employee_groups.name, ruleSetName: rule_sets.name })
      .from(employee_groups)
      .leftJoin(
        rule_sets,
        and(eq(rule_sets.employee_group_id, employee_groups.id), eq(rule_sets.scope, "GROUP"))
      )
      .where(and(eq(employee_groups.id, groupId), eq(employee_groups.organization_id, organizationId)))
      .limit(1);
    if (!group) throw new NotFoundException("Group not found.");
    if (group.ruleSetName) {
      throw new ConflictException(
        `${group.name} already has the rule set "${group.ruleSetName}". A group can have only one.`
      );
    }
  }

  /** Runs a write; a unique-index clash (two admins at once) becomes a clear 409. */
  private async withConflictMessages<T>(name: string, write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (err) {
      const { code, constraint } = pgError(err);
      const message = code === "23505" ? conflictMessage(constraint, name.trim()) : null;
      if (message) throw new ConflictException(message);
      throw err;
    }
  }
}
