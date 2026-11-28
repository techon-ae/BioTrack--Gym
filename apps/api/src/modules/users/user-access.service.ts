import { BadRequestException, ForbiddenException, HttpException, Injectable, NotFoundException } from "@nestjs/common";
import {
  branches,
  departments,
  employee_groups,
  employees,
  user_access_items,
  users,
  and,
  eq,
  inArray,
  type Database,
} from "@biometric/db";
import {
  ACCESS_KINDS_WITH_ITEMS,
  ACCESS_SCOPE_LABEL,
  Role,
  canWriteBranches,
  defaultAccessKind,
  type AccessScopeInput,
  type AccessScopeKind,
  type AccessSummary,
  type ResolvedScope,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { employeeWhere } from "../../common/scope/scope-filter";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface CheckedAccess {
  kind: AccessScopeKind;
  ids: string[];
}

/** One account's facts needed to describe its access. */
export interface AccessRow {
  id: string;
  role: string;
  accessScope: AccessScopeKind | null;
  branchId: string | null;
  branchName: string | null;
  employeeDepartmentId: string | null;
  employeeDepartmentName: string | null;
}

/**
 * Data access of accounts: checks what someone wants to grant, stores it, and describes it.
 * Nobody can grant more than they can reach themselves.
 */
@Injectable()
export class UserAccessService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  /** The access an account gets when none is chosen: its role's default (a Branch Admin keeps its branch). */
  defaultFor(role: string, branchId?: string | null): AccessScopeInput {
    const kind = defaultAccessKind(role);
    return { kind, ids: kind === "BRANCHES" && branchId ? [branchId] : [] };
  }

  /** True when the data an account sees now fits inside the viewer's own access. */
  async isWithin(
    organizationId: string,
    viewer: ResolvedScope,
    account: { id: string; role: string; accessScope: AccessScopeKind | null; branchId: string | null; employeeId: string | null }
  ): Promise<boolean> {
    if (viewer.kind === "ALL") return true;
    if (account.role === Role.COMPANY_ADMIN) return false;
    const items = account.accessScope
      ? await this.db
          .select({
            branchId: user_access_items.branch_id,
            departmentId: user_access_items.department_id,
            groupId: user_access_items.employee_group_id,
          })
          .from(user_access_items)
          .where(and(eq(user_access_items.user_id, account.id), eq(user_access_items.organization_id, organizationId)))
      : [];
    const requested = account.accessScope
      ? { kind: account.accessScope, ids: items.map((i) => (i.branchId ?? i.departmentId ?? i.groupId)!) }
      : this.defaultFor(account.role, account.branchId);
    try {
      await this.check(organizationId, viewer, requested, account.employeeId);
      return true;
    } catch (err) {
      // "Too wide", "not found" and "nothing chosen" all mean no; anything else is a real failure.
      if (err instanceof HttpException) return false;
      throw err;
    }
  }

  /** Checks the requested access and returns it cleaned up, or throws a plain-English error. */
  async check(
    organizationId: string,
    actor: ResolvedScope,
    input: AccessScopeInput,
    linkedEmployeeId: string | null
  ): Promise<CheckedAccess> {
    const kind = input.kind;
    const ids = [...new Set(input.ids ?? [])];
    const label = ACCESS_SCOPE_LABEL[kind].label.toLowerCase();

    if (ACCESS_KINDS_WITH_ITEMS.includes(kind) && ids.length === 0) {
      throw new BadRequestException(`Pick at least one item for "${label}".`);
    }
    if ((kind === "OWN_TEAM" || kind === "SELF") && !linkedEmployeeId) {
      throw new BadRequestException(`"${ACCESS_SCOPE_LABEL[kind].label}" needs a linked employee record.`);
    }

    const tooWide = () =>
      new ForbiddenException("You can only give access within what your own access covers.");

    switch (kind) {
      case "ALL":
        if (actor.kind !== "ALL") throw tooWide();
        return { kind, ids: [] };
      case "BRANCHES": {
        await this.assertAllExist(organizationId, "branch", ids);
        if (!canWriteBranches(actor, ids)) throw tooWide();
        return { kind, ids };
      }
      case "DEPARTMENTS": {
        const rows = await this.db
          .select({ id: departments.id, branchId: departments.branch_id })
          .from(departments)
          .where(and(inArray(departments.id, ids), eq(departments.organization_id, organizationId)));
        if (rows.length !== ids.length) throw new NotFoundException("A chosen department does not belong to this company.");
        // A department-limited person may pass on their own departments; branch-limited ones any in their branches.
        const ownDepartments = actor.employees.by === "DEPARTMENT" ? actor.employees.ids : null;
        const allowed =
          actor.kind === "ALL" ||
          canWriteBranches(actor, rows.map((r) => r.branchId)) ||
          (ownDepartments !== null && ids.every((id) => ownDepartments.includes(id)));
        if (!allowed) throw tooWide();
        return { kind, ids };
      }
      case "GROUPS": {
        await this.assertAllExist(organizationId, "group", ids);
        // Groups can span branches, so only Everyone (or those very groups) may hand them out.
        const ownGroups = actor.employees.by === "GROUP" ? actor.employees.ids : null;
        if (actor.kind !== "ALL" && !(ownGroups && ids.every((id) => ownGroups.includes(id)))) throw tooWide();
        return { kind, ids };
      }
      default: {
        // OWN_TEAM and SELF follow the linked employee, who must be someone the granting person can see.
        const [visible] = await this.db
          .select({ id: employees.id })
          .from(employees)
          .where(
            and(eq(employees.id, linkedEmployeeId!), eq(employees.organization_id, organizationId), employeeWhere(actor))
          );
        if (!visible) throw new NotFoundException("Linked employee record not found.");
        return { kind, ids: [] };
      }
    }
  }

  private async assertAllExist(organizationId: string, what: "branch" | "group", ids: string[]) {
    const table = what === "branch" ? branches : employee_groups;
    const rows = await this.db
      .select({ id: table.id })
      .from(table)
      .where(and(inArray(table.id, ids), eq(table.organization_id, organizationId)));
    if (rows.length !== ids.length) throw new NotFoundException(`A chosen ${what} does not belong to this company.`);
  }

  /** Stores the access on an account, replacing what it had. */
  async save(tx: Tx, organizationId: string, userId: string, access: CheckedAccess) {
    await tx.update(users).set({ access_scope: access.kind }).where(eq(users.id, userId));
    await tx.delete(user_access_items).where(eq(user_access_items.user_id, userId));
    if (access.ids.length === 0) return;
    await tx.insert(user_access_items).values(
      access.ids.map((id) => ({
        organization_id: organizationId,
        user_id: userId,
        branch_id: access.kind === "BRANCHES" ? id : null,
        department_id: access.kind === "DEPARTMENTS" ? id : null,
        employee_group_id: access.kind === "GROUPS" ? id : null,
      }))
    );
  }

  /** What each account sees, with names, for lists ("Abu Dhabi, Dubai", "Own team (Sales)"). */
  async summaries(organizationId: string, rows: AccessRow[]): Promise<Map<string, AccessSummary>> {
    const ids = rows.map((r) => r.id);
    const items = ids.length
      ? await this.db
          .select({
            userId: user_access_items.user_id,
            branchId: user_access_items.branch_id,
            branchName: branches.name,
            departmentId: user_access_items.department_id,
            departmentName: departments.name,
            groupId: user_access_items.employee_group_id,
            groupName: employee_groups.name,
          })
          .from(user_access_items)
          .leftJoin(branches, eq(user_access_items.branch_id, branches.id))
          .leftJoin(departments, eq(user_access_items.department_id, departments.id))
          .leftJoin(employee_groups, eq(user_access_items.employee_group_id, employee_groups.id))
          .where(and(eq(user_access_items.organization_id, organizationId), inArray(user_access_items.user_id, ids)))
      : [];

    const result = new Map<string, AccessSummary>();
    for (const r of rows) {
      const kind = r.role === "COMPANY_ADMIN" ? "ALL" : (r.accessScope ?? defaultAccessKind(r.role));
      let list: { id: string; name: string }[] = [];
      if (kind === "OWN_TEAM" && r.employeeDepartmentId) {
        list = [{ id: r.employeeDepartmentId, name: r.employeeDepartmentName ?? "" }];
      } else if (kind === "BRANCHES" && !r.accessScope && r.branchId) {
        list = [{ id: r.branchId, name: r.branchName ?? "" }];
      } else {
        list = items
          .filter((i) => i.userId === r.id)
          .map((i) => ({
            id: (i.branchId ?? i.departmentId ?? i.groupId) as string,
            name: (i.branchName ?? i.departmentName ?? i.groupName ?? "") as string,
          }));
      }
      result.set(r.id, { kind, items: list });
    }
    return result;
  }
}
