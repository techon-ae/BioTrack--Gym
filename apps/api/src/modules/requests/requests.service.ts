import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  audit_logs,
  branches,
  departments,
  employees,
  leave_types,
  organizations,
  punches,
  request_histories,
  requests,
  and,
  asc,
  desc,
  eq,
  inArray,
  sql,
} from "@biometric/db";
import { localToUtc } from "@biometric/punch-core";
import {
  FULL_SCOPE,
  LEAVE_TYPES,
  RequestType,
  approvalStep,
  nextDay,
  requestWorkDates,
  storedToInput,
  validateRequest,
  type ApprovalSettings,
  type PendingCounts,
  type RequestDetail,
  type RequestInput,
  type RequestItem,
  type RequestPage,
  type RequestStatus,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { RecalcQueueService } from "../attendance-queue/recalc-queue.service";
import { assertDatesOpen } from "../attendance-queue/attendance-lock";
import { LeaveLimitService } from "../leave/leave-limit.service";
import { assertCan, can, scopeCondition, scopeFor, type RequestActor } from "./request-access";
import type { CreateOwnRequestDto, CreateRequestDto, ListRequestsQueryDto } from "./dto";

const TYPES = Object.values(RequestType);
const DEFAULT_PAGE_SIZE = 25;

type Decision = "APPROVED" | "REJECTED" | "REVOKED";
type Tx = Parameters<Parameters<DatabaseService["db"]["transaction"]>[0]>[0];

const userName = (
  column: typeof requests.created_by_user_id | typeof requests.decided_by_user_id | typeof requests.manager_approved_by_user_id | typeof request_histories.by_user_id
) =>
  sql<string | null>`(select coalesce(u.email, u.username) from users u where u.id = ${column})`;

/** Columns of one request row, joined with the employee, branch and department. */
const COLUMNS = {
  id: requests.id,
  type: requests.type,
  status: requests.status,
  employeeId: requests.employee_id,
  employeeName: sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`,
  employeeCode: employees.employee_code,
  branchName: branches.name,
  departmentName: departments.name,
  timezone: branches.timezone,
  punchTime: requests.punch_time,
  punchState: requests.punch_state,
  startAt: requests.start_at,
  endAt: requests.end_at,
  leaveType: requests.leave_type,
  reason: requests.reason,
  autoApproved: requests.auto_approved,
  createdAt: requests.created_at,
  createdByName: userName(requests.created_by_user_id),
  decidedAt: requests.decided_at,
  decidedByName: userName(requests.decided_by_user_id),
  managerApprovedAt: requests.manager_approved_at,
  managerApprovedByName: userName(requests.manager_approved_by_user_id),
  managerApprovedById: requests.manager_approved_by_user_id,
};

/** Postgres error code, also when the driver wraps the error in `cause`. */
const pgCode = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
};

@Injectable()
export class RequestsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly recalc: RecalcQueueService,
    private readonly leaveLimit: LeaveLimitService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  private joined() {
    return this.db
      .select(COLUMNS)
      .from(requests)
      .innerJoin(employees, eq(requests.employee_id, employees.id))
      .innerJoin(branches, eq(employees.branch_id, branches.id))
      .leftJoin(departments, eq(employees.department_id, departments.id));
  }

  // ── Reading ───────────────────────────────────────────────────────

  /** Requests the person may handle (their scope), for the types they can read. */
  async list(actor: RequestActor, query: ListRequestsQueryDto): Promise<RequestPage> {
    const types = query.type ? [query.type] : TYPES.filter((t) => can(actor, t, "read"));
    if (query.type) assertCan(actor, query.type, "read");
    if (types.length === 0) throw new ForbiddenException("You do not have permission to see requests.");
    const scope = await scopeFor(this.db, actor);
    return this.page(
      and(
        inArray(requests.type, types),
        scopeCondition(scope),
        query.employeeId ? eq(requests.employee_id, query.employeeId) : undefined,
        query.leaveType ? eq(requests.leave_type, query.leaveType) : undefined,
        query.search?.trim()
          ? sql`(concat_ws(' ', ${employees.first_name}, ${employees.last_name}) ILIKE ${`%${query.search.trim()}%`} OR ${employees.employee_code} ILIKE ${`%${query.search.trim()}%`})`
          : undefined,
        query.from ? sql`${requests.end_at} > ${query.from}::date` : undefined,
        query.to ? sql`${requests.start_at} < (${query.to}::date + 1)` : undefined
      ),
      actor.organizationId,
      query
    );
  }

  /** The signed-in employee's own requests. */
  async listMine(actor: RequestActor, query: ListRequestsQueryDto): Promise<RequestPage> {
    const employeeId = this.ownEmployee(actor);
    return this.page(
      and(eq(requests.employee_id, employeeId), query.type ? eq(requests.type, query.type) : undefined),
      actor.organizationId,
      query
    );
  }

  private async page(where: ReturnType<typeof and>, organizationId: string, query: ListRequestsQueryDto) {
    const status = query.status ?? "PENDING";
    const size = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const current = query.page ?? 1;
    const condition = and(
      eq(requests.organization_id, organizationId),
      where,
      status === "ALL" ? undefined : eq(requests.status, status)
    );
    const [items, [{ total }]] = await Promise.all([
      this.joined()
        .where(condition)
        // Pending: oldest first, so nothing waits forever. Others: newest first.
        .orderBy(status === "PENDING" ? asc(requests.created_at) : desc(requests.created_at), desc(requests.id))
        .limit(size)
        .offset((current - 1) * size),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(requests)
        .innerJoin(employees, eq(requests.employee_id, employees.id))
        .where(condition),
    ]);
    return { items: items as unknown as RequestItem[], total, page: current, pageSize: size };
  }

  /** Pending requests per type in the person's scope (types they cannot read show 0). */
  async pendingCounts(actor: RequestActor): Promise<PendingCounts> {
    const counts = { MANUAL_LOG: 0, LEAVE: 0, OVERTIME: 0, TRAINING: 0 } as PendingCounts;
    const types = TYPES.filter((t) => can(actor, t, "read"));
    if (types.length === 0) return counts;
    const scope = await scopeFor(this.db, actor);
    const rows = await this.db
      .select({ type: requests.type, n: sql<number>`count(*)::int` })
      .from(requests)
      .innerJoin(employees, eq(requests.employee_id, employees.id))
      .where(
        and(
          eq(requests.organization_id, actor.organizationId),
          eq(requests.status, "PENDING"),
          inArray(requests.type, types),
          scopeCondition(scope)
        )
      )
      .groupBy(requests.type);
    for (const r of rows) counts[r.type] = r.n;
    return counts;
  }

  /** One request with its history. `mine`: only the signed-in employee's own. */
  async getOne(actor: RequestActor, id: string, mine = false): Promise<RequestDetail> {
    const row = mine ? await this.findOwn(actor, id) : await this.findInScope(actor, id);
    if (!mine) assertCan(actor, row.type, "read");
    const history = await this.db
      .select({
        id: request_histories.id,
        action: request_histories.action,
        byName: userName(request_histories.by_user_id),
        note: request_histories.note,
        createdAt: request_histories.created_at,
      })
      .from(request_histories)
      .where(and(eq(request_histories.request_id, id), eq(request_histories.organization_id, actor.organizationId)))
      .orderBy(asc(request_histories.created_at));
    return { ...(row as unknown as RequestItem), history: history as unknown as RequestDetail["history"] };
  }

  /** A request in the person's scope; 404 for another company's or out of scope. */
  private async findInScope(actor: RequestActor, id: string) {
    const scope = await scopeFor(this.db, actor);
    const [row] = await this.joined().where(
      and(eq(requests.id, id), eq(requests.organization_id, actor.organizationId), scopeCondition(scope))
    );
    if (!row) throw new NotFoundException("Request not found.");
    return row;
  }

  private async findOwn(actor: RequestActor, id: string) {
    const employeeId = this.ownEmployee(actor);
    const [row] = await this.joined().where(
      and(eq(requests.id, id), eq(requests.organization_id, actor.organizationId), eq(requests.employee_id, employeeId))
    );
    if (!row) throw new NotFoundException("Request not found.");
    return row;
  }

  private ownEmployee(actor: RequestActor): string {
    if (!actor.employeeId) throw new ForbiddenException("Your account is not linked to an employee record.");
    return actor.employeeId;
  }

  /** Active employees the person may add requests for, matching a search (max 20). */
  async employeeOptions(actor: RequestActor, search?: string, limit?: number) {
    const scope = await scopeFor(this.db, actor);
    const q = search?.trim();
    return this.db
      .select({
        value: employees.id,
        label: sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`,
        description: sql<string>`concat_ws(', ', ${employees.employee_code}, ${departments.name})`,
      })
      .from(employees)
      .leftJoin(departments, eq(employees.department_id, departments.id))
      .where(
        and(
          eq(employees.organization_id, actor.organizationId),
          sql`${employees.status} <> 'TERMINATED'`,
          scopeCondition(scope),
          q
            ? sql`(${employees.first_name} ILIKE ${`%${q}%`} OR ${employees.last_name} ILIKE ${`%${q}%`} OR ${employees.employee_code} ILIKE ${`%${q}%`})`
            : undefined
        )
      )
      .orderBy(asc(employees.first_name))
      .limit(Math.min(Math.max(limit ?? 20, 1), 1000));
  }

  // ── Adding ────────────────────────────────────────────────────────

  /** A manager or admin adds a request for an employee in their scope. */
  async create(actor: RequestActor, dto: CreateRequestDto): Promise<RequestDetail> {
    assertCan(actor, dto.type, "create");
    const autoApprove = dto.autoApprove === true;
    if (autoApprove) {
      assertCan(actor, dto.type, "update");
      if (dto.employeeId === actor.employeeId) {
        throw new ForbiddenException("You cannot approve your own request. Add it without auto approve.");
      }
    }
    const id = await this.insert(actor, { ...dto, employeeId: dto.employeeId }, autoApprove, false);
    return this.getOne(actor, id);
  }

  /** An employee adds their own request. It always waits for approval. */
  async createOwn(actor: RequestActor, dto: CreateOwnRequestDto): Promise<RequestDetail> {
    const employeeId = this.ownEmployee(actor);
    const id = await this.insert(actor, { ...dto, employeeId }, false, true);
    return this.getOne(actor, id, true);
  }

  private async insert(actor: RequestActor, input: RequestInput, autoApprove: boolean, own: boolean): Promise<string> {
    const errors = validateRequest(input);
    if (errors.length) throw new BadRequestException(errors.join(" "));

    const scope = own ? FULL_SCOPE : await scopeFor(this.db, actor);
    const [employee] = await this.db
      .select({ id: employees.id, status: employees.status, timezone: branches.timezone })
      .from(employees)
      .innerJoin(branches, eq(employees.branch_id, branches.id))
      .where(and(eq(employees.id, input.employeeId), eq(employees.organization_id, actor.organizationId), scopeCondition(scope)));
    if (!employee) throw new NotFoundException("Employee not found.");
    if (employee.status === "TERMINATED") throw new BadRequestException("This employee has left the company.");

    await assertDatesOpen(this.db, actor.organizationId, requestWorkDates(input));
    if (input.type === "LEAVE" && input.leaveType) await this.assertLeaveType(actor.organizationId, input.leaveType);
    let limit = null;
    if (input.type === "LEAVE") {
      await this.leaveLimit.assertKindChosen(actor.organizationId, input.leaveType);
      if (input.leaveType) {
        const asked = { employeeId: employee.id, leaveType: input.leaveType, startDate: input.startDate!, endDate: input.endDate! };
        limit = await this.leaveLimit.prepare(actor.organizationId, asked);
      }
    }
    const times = this.toColumns(input, employee.timezone);
    const now = new Date();
    try {
      return await this.db.transaction(async (tx) => {
        // Adding it already approved is an approval; a waiting one also counts what others are waiting for.
        await limit?.(tx, { countPending: !autoApprove });
        const [created] = await tx
          .insert(requests)
          .values({
            organization_id: actor.organizationId,
            employee_id: employee.id,
            type: input.type,
            status: autoApprove ? "APPROVED" : "PENDING",
            ...times,
            leave_type: input.type === "LEAVE" ? (input.leaveType ?? null) : null,
            reason: input.reason?.trim() || null,
            auto_approved: autoApprove,
            created_by_user_id: actor.id,
            decided_by_user_id: autoApprove ? actor.id : null,
            decided_at: autoApprove ? now : null,
          })
          .returning({ id: requests.id });

        await tx.insert(request_histories).values([
          { organization_id: actor.organizationId, request_id: created.id, action: "CREATED", by_user_id: actor.id },
          ...(autoApprove
            ? [{ organization_id: actor.organizationId, request_id: created.id, action: "AUTO_APPROVED" as const, by_user_id: actor.id }]
            : []),
        ]);
        if (autoApprove) {
          await this.applyApproval(tx, actor.organizationId, { id: created.id, employeeId: employee.id, type: input.type, ...times });
          await this.recalc.queueDays(tx, actor.organizationId, employee.id, requestWorkDates(input), {
            spill: input.type !== "LEAVE",
          });
        }
        await this.audit(tx, actor, autoApprove ? "REQUEST_AUTO_APPROVED" : "REQUEST_CREATED", created.id, {
          type: input.type,
          employeeId: employee.id,
        });
        return created.id;
      });
    } catch (err) {
      throw this.friendly(err);
    }
  }

  /** A built-in leave type, or one the company added and has not switched off. */
  private async assertLeaveType(organizationId: string, type: string) {
    if ((LEAVE_TYPES as readonly string[]).includes(type)) return;
    const [own] = await this.db
      .select({ id: leave_types.id })
      .from(leave_types)
      .where(and(eq(leave_types.organization_id, organizationId), eq(leave_types.name, type), eq(leave_types.is_active, true)));
    if (!own) throw new BadRequestException(`"${type}" is not a leave type.`);
  }

  /** Branch wall-clock input to UTC columns. Leave runs from midnight to the midnight after its last day. */
  private toColumns(input: RequestInput, timeZone: string) {
    const at = (local: string) => {
      const r = localToUtc(`${local}:00`, timeZone);
      if (!r) throw new BadRequestException("A date or time is not valid.");
      return r.at;
    };
    if (input.type === "MANUAL_LOG") {
      return { punch_time: at(input.punchTime!), punch_state: input.punchState!, start_at: null, end_at: null };
    }
    if (input.type === "LEAVE") {
      return {
        start_at: at(`${input.startDate}T00:00`),
        end_at: at(`${nextDay(input.endDate!)}T00:00`),
        punch_time: null,
        punch_state: null,
      };
    }
    return { start_at: at(input.startAt!), end_at: at(input.endAt!), punch_time: null, punch_state: null };
  }

  // ── Deciding ──────────────────────────────────────────────────────

  approve(actor: RequestActor, id: string, note?: string) {
    return this.decide(actor, id, "APPROVED", note);
  }

  reject(actor: RequestActor, id: string, note?: string) {
    return this.decide(actor, id, "REJECTED", note);
  }

  revoke(actor: RequestActor, id: string, note?: string) {
    return this.decide(actor, id, "REVOKED", note);
  }

  /**
   * One status change. The UPDATE only matches while the request is still in the status
   * the action needs, so when two managers act at once the second matches nothing and is
   * told it was already decided. Status, history line and recalculation share a transaction.
   */
  private async decide(actor: RequestActor, id: string, decision: Decision, note?: string): Promise<RequestDetail> {
    const row = await this.findInScope(actor, id);
    assertCan(actor, row.type, decision === "REVOKED" ? "delete" : "update");
    if (actor.employeeId && actor.employeeId === row.employeeId) {
      throw new ForbiddenException("You cannot decide your own request.");
    }
    // Allowances and balances may have changed since the request was made, so approving checks again.
    const limit = decision === "APPROVED" ? await this.limitFor(actor.organizationId, row) : null;
    if (decision === "APPROVED") {
      const step = approvalStep({
        twoStep: (await this.settings(actor.organizationId)).twoStepApproval,
        actorRole: actor.role,
        actorId: actor.id,
        managerApprovedBy: row.managerApprovedById,
      });
      if ("refused" in step) throw new ForbiddenException(step.refused);
      if (step.step === "MANAGER") {
        await limit?.(this.db, { countPending: false });
        return this.managerApprove(actor, row, note);
      }
    }
    const from: RequestStatus = decision === "REVOKED" ? "APPROVED" : "PENDING";
    // Approving or revoking changes attendance, so it cannot touch a locked period. Rejecting changes nothing.
    if (decision !== "REJECTED") await assertDatesOpen(this.db, actor.organizationId, requestWorkDates(storedToInput(row, row.timezone)));

    await this.db.transaction(async (tx) => {
      const changed = await tx
        .update(requests)
        .set({ status: decision, decided_by_user_id: actor.id, decided_at: new Date(), updated_at: new Date() })
        .where(and(eq(requests.id, id), eq(requests.organization_id, actor.organizationId), eq(requests.status, from)))
        .returning({ id: requests.id });
      if (changed.length === 0) {
        throw new ConflictException(
          decision === "REVOKED"
            ? "Only an approved request can be revoked. It may have changed; refresh the list."
            : "This request was already decided by someone else."
        );
      }

      // After the status change, so "already decided" is reported first; a refusal undoes it.
      await limit?.(tx, { countPending: false });

      await tx.insert(request_histories).values({
        organization_id: actor.organizationId,
        request_id: id,
        action: decision,
        by_user_id: actor.id,
        note: note?.trim() || null,
      });

      if (decision !== "REJECTED") {
        if (decision === "APPROVED") {
          await this.applyApproval(tx, actor.organizationId, {
            id,
            employeeId: row.employeeId,
            type: row.type,
            punch_time: row.punchTime,
            punch_state: row.punchState,
          });
        }
        // A revoked manual punch stays (punches are append-only) but stops counting:
        // the attendance engine only counts a MANUAL punch while its request is APPROVED.
        const local = storedToInput(row, row.timezone);
        await this.recalc.queueDays(tx, actor.organizationId, row.employeeId, requestWorkDates(local), {
          spill: row.type !== "LEAVE",
        });
      }

      await this.audit(tx, actor, `REQUEST_${decision}`, id, { type: row.type, employeeId: row.employeeId });
    });
    return this.getOne(actor, id);
  }

  /** The balance check for approving a stored request; null when it is not a limited leave. */
  private limitFor(organizationId: string, row: Awaited<ReturnType<RequestsService["findInScope"]>>) {
    if (row.type !== "LEAVE" || !row.leaveType) return null;
    const { startDate, endDate } = storedToInput(row, row.timezone);
    if (!startDate || !endDate) return null;
    return this.leaveLimit.prepare(organizationId, {
      employeeId: row.employeeId,
      leaveType: row.leaveType,
      startDate,
      endDate,
      excludeRequestId: row.id,
    });
  }

  /** Two-step approval, first step: the manager agrees. The request stays PENDING for HR; attendance does not change yet. */
  private async managerApprove(actor: RequestActor, row: { employeeId: string; type: string } & { id: string }, note?: string): Promise<RequestDetail> {
    await this.db.transaction(async (tx) => {
      const changed = await tx
        .update(requests)
        .set({ manager_approved_by_user_id: actor.id, manager_approved_at: new Date(), updated_at: new Date() })
        .where(
          and(
            eq(requests.id, row.id),
            eq(requests.organization_id, actor.organizationId),
            eq(requests.status, "PENDING"),
            sql`${requests.manager_approved_by_user_id} IS NULL`
          )
        )
        .returning({ id: requests.id });
      if (changed.length === 0) throw new ConflictException("This request was already approved by a manager or decided.");
      await tx.insert(request_histories).values({
        organization_id: actor.organizationId,
        request_id: row.id,
        action: "MANAGER_APPROVED",
        by_user_id: actor.id,
        note: note?.trim() || null,
      });
      await this.audit(tx, actor, "REQUEST_MANAGER_APPROVED", row.id, { type: row.type, employeeId: row.employeeId });
    });
    return this.getOne(actor, row.id);
  }

  /** The company's approval setting. */
  async settings(organizationId: string): Promise<ApprovalSettings> {
    const [org] = await this.db
      .select({ twoStep: organizations.two_step_approval })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    return { twoStepApproval: org?.twoStep ?? false };
  }

  /** Turns two-step approval on or off (company admin only, checked by the controller). */
  async saveSettings(actor: RequestActor, settings: ApprovalSettings): Promise<ApprovalSettings> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(organizations)
        .set({ two_step_approval: settings.twoStepApproval, updated_at: new Date() })
        .where(eq(organizations.id, actor.organizationId));
      await this.audit(tx, actor, "APPROVAL_SETTINGS_CHANGED", actor.organizationId, { ...settings });
    });
    return this.settings(actor.organizationId);
  }

  /** What an approval changes besides the status: a manual log becomes one MANUAL punch. */
  private async applyApproval(
    tx: Tx,
    organizationId: string,
    r: { id: string; employeeId: string; type: string; punch_time: Date | null; punch_state: string | null }
  ) {
    if (r.type !== "MANUAL_LOG" || !r.punch_time) return;
    await tx.insert(punches).values({
      organization_id: organizationId,
      employee_id: r.employeeId,
      punched_at: r.punch_time,
      punch_state: (r.punch_state ?? "UNKNOWN") as "UNKNOWN",
      source: "MANUAL",
      request_id: r.id,
    });
  }

  private async audit(tx: Tx, actor: RequestActor, action: string, requestId: string, details: Record<string, unknown>) {
    await tx.insert(audit_logs).values({
      organization_id: actor.organizationId,
      user_id: actor.id,
      action,
      entity: "requests",
      entity_id: requestId,
      details,
    });
  }

  private friendly(err: unknown): unknown {
    if (pgCode(err) === "23P01") {
      return new ConflictException("This employee already has leave on some of those days.");
    }
    return err;
  }
}
