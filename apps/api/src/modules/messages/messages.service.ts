import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import {
  branches,
  departments,
  designation_branches,
  designation_departments,
  designations,
  devices,
  employees,
  message_deliveries,
  message_targets,
  messages,
  and,
  asc,
  desc,
  eq,
  inArray,
  sql,
} from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { inIds } from "../../common/scope/scope-filter";
import {
  CreateMessageDto,
  DEFAULT_MESSAGES_PAGE_SIZE,
  MAX_MESSAGES_PAGE_SIZE,
  ListMessagesQueryDto,
  SearchEmployeesQueryDto,
} from "./dto";
import { MessageAudienceService, type MessageAudience } from "./message-audience.service";
import {
  getMessageEndsAt,
  getMessageStatus,
  normalizePage,
  toLikePattern,
} from "./messages.utils";

/** Employee picker results per search; the UI asks the user to narrow the search beyond this. */
const EMPLOYEE_SEARCH_LIMIT = 20;

export type TargetType = "BRANCH" | "DEPARTMENT" | "DESIGNATION" | "EMPLOYEE";

export interface TargetItem {
  type: TargetType;
  id: string;
  name: string;
}

type MessageRow = Awaited<ReturnType<MessagesService["findRows"]>>[number];
type MessageConditions = ReturnType<MessagesService["conditions"]>;

@Injectable()
export class MessagesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly audience: MessageAudienceService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** One page of messages, the total match count and tile totals for the whole scope. */
  async list(organizationId: string, branchScope: string[] | null, query: ListMessagesQueryDto) {
    const { page, pageSize, offset } = normalizePage(
      query.page,
      query.pageSize,
      DEFAULT_MESSAGES_PAGE_SIZE,
      MAX_MESSAGES_PAGE_SIZE
    );
    const conditions = this.conditions(organizationId, branchScope, undefined, query.search);

    const [rows, total, summary] = await Promise.all([
      this.findRows(conditions, { limit: pageSize, offset }),
      this.countMessages(conditions),
      this.getSummary(organizationId, branchScope),
    ]);
    const items = await this.toItems(organizationId, rows);
    return { items, total, page, pageSize, summary };
  }

  /**
   * One message with its targets and per-device delivery status.
   * A Branch Admin only sees the deliveries of their own branch.
   */
  async getOne(organizationId: string, id: string, branchScope: string[] | null = null) {
    const [row] = await this.findRows(this.conditions(organizationId, branchScope, id), {
      limit: 1,
      offset: 0,
    });
    if (!row) throw new NotFoundException("Message not found in this organization.");
    const [item] = await this.toItems(organizationId, [row]);

    const deliveries = await this.db
      .select({
        deviceId: devices.id,
        deviceName: devices.name,
        branchName: branches.name,
        status: message_deliveries.status,
        sentAt: message_deliveries.sent_at,
        error: message_deliveries.error,
      })
      .from(message_deliveries)
      .innerJoin(devices, eq(message_deliveries.device_id, devices.id))
      .innerJoin(branches, eq(devices.branch_id, branches.id))
      .where(
        and(
          eq(message_deliveries.message_id, id),
          eq(message_deliveries.organization_id, organizationId),
          inIds(devices.branch_id, branchScope)
        )
      )
      .orderBy(asc(branches.name), asc(devices.name));

    return { ...item, deliveries };
  }

  /**
   * Sends a message: validates the audience, resolves the devices (Rule A), then saves
   * the message, its targets and one PENDING delivery per device in one transaction.
   * Devices pick the deliveries up through the push endpoints (see device-push).
   */
  async create(
    organizationId: string,
    userId: string,
    dto: CreateMessageDto,
    branchScope: string[] | null = null
  ) {
    const audience = this.buildAudience(dto);
    const deviceIds = await this.audience.resolveDeviceIds(organizationId, audience, branchScope);
    if (deviceIds.length === 0) {
      throw new BadRequestException("No active devices found for the selected targets.");
    }

    const startsAt = dto.startsAt ? new Date(dto.startsAt) : new Date();
    const targetRows = this.toTargetRows(organizationId, audience);

    const messageId = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(messages)
        .values({
          organization_id: organizationId,
          kind: dto.kind,
          content: dto.content.trim(),
          starts_at: startsAt,
          duration_minutes: dto.durationMinutes,
          created_by_user_id: userId,
        })
        .returning({ id: messages.id });

      await tx
        .insert(message_targets)
        .values(targetRows.map((t) => ({ ...t, message_id: created.id })));
      await tx.insert(message_deliveries).values(
        deviceIds.map((deviceId) => ({
          organization_id: organizationId,
          message_id: created.id,
          device_id: deviceId,
        }))
      );
      return created.id;
    });

    const message = await this.getOne(organizationId, messageId, branchScope);
    return {
      message: `Message queued for ${deviceIds.length} device${deviceIds.length === 1 ? "" : "s"}.`,
      item: message,
    };
  }

  /**
   * Deletes a message; its targets and deliveries cascade. A Branch Admin cannot delete a
   * message that also reaches other branches. Devices that already received it keep
   * showing it until it expires.
   */
  /**
   * Queues a FAILED delivery again (status back to PENDING, so the device picks it up on its
   * next poll). Only failed deliveries of a message that is still inside its display window can
   * be retried: resending an ended message would only fail as expired again.
   */
  async retryDelivery(
    organizationId: string,
    messageId: string,
    deviceId: string,
    branchScope: string[] | null = null
  ) {
    const [row] = await this.db
      .select({
        status: message_deliveries.status,
        startsAt: messages.starts_at,
        durationMinutes: messages.duration_minutes,
      })
      .from(message_deliveries)
      .innerJoin(messages, eq(message_deliveries.message_id, messages.id))
      .innerJoin(devices, eq(message_deliveries.device_id, devices.id))
      .where(
        and(
          eq(message_deliveries.message_id, messageId),
          eq(message_deliveries.device_id, deviceId),
          eq(message_deliveries.organization_id, organizationId),
          inIds(devices.branch_id, branchScope)
        )
      )
      .limit(1);
    if (!row) throw new NotFoundException("Delivery not found for this message and device.");
    if (row.status !== "FAILED") {
      throw new BadRequestException("Only failed deliveries can be retried.");
    }
    if (getMessageStatus(row.startsAt, row.durationMinutes) === "EXPIRED") {
      throw new BadRequestException("This message has already ended, so it cannot be resent.");
    }

    // The status guard keeps a double click from re-queueing a delivery that already moved on.
    await this.db
      .update(message_deliveries)
      .set({ status: "PENDING", error: null, sent_at: null })
      .where(
        and(
          eq(message_deliveries.message_id, messageId),
          eq(message_deliveries.device_id, deviceId),
          eq(message_deliveries.organization_id, organizationId),
          eq(message_deliveries.status, "FAILED")
        )
      );

    return { message: "Delivery queued again.", item: await this.getOne(organizationId, messageId, branchScope) };
  }

  async remove(organizationId: string, id: string, branchScope: string[] | null = null) {
    const [row] = await this.findRows(this.conditions(organizationId, branchScope, id), {
      limit: 1,
      offset: 0,
    });
    if (!row) throw new NotFoundException("Message not found in this organization.");

    if (branchScope) {
      const [outside] = await this.db
        .select({ id: message_deliveries.id })
        .from(message_deliveries)
        .innerJoin(devices, eq(message_deliveries.device_id, devices.id))
        .where(
          and(
            eq(message_deliveries.message_id, id),
            sql`not (${inIds(devices.branch_id, branchScope)})`
          )
        )
        .limit(1);
      if (outside) {
        throw new ForbiddenException("This message also targets other branches.");
      }
    }

    await this.db
      .delete(messages)
      .where(and(eq(messages.id, id), eq(messages.organization_id, organizationId)));
    return { message: "Message deleted.", id };
  }

  /** Branch, department and designation choices for the compose form (Branch Admins see only their branch). */
  async getOptions(organizationId: string, branchScope: string[] | null = null) {
    const [
      branchRows,
      departmentRows,
      designationRows,
      designationBranchRows,
      designationDepartmentRows,
    ] = await Promise.all([
      this.db
        .select({ id: branches.id, name: branches.name })
        .from(branches)
        .where(
          and(
            eq(branches.organization_id, organizationId),
            eq(branches.is_active, true),
            inIds(branches.id, branchScope)
          )
        )
        .orderBy(asc(branches.name)),
      this.db
        .select({ id: departments.id, name: departments.name, branchId: departments.branch_id })
        .from(departments)
        .where(
          and(
            eq(departments.organization_id, organizationId),
            eq(departments.is_active, true),
            inIds(departments.branch_id, branchScope)
          )
        )
        .orderBy(asc(departments.name)),
      this.db
        .select({ id: designations.id, name: designations.name })
        .from(designations)
        .where(
          and(eq(designations.organization_id, organizationId), eq(designations.is_active, true))
        )
        .orderBy(asc(designations.name)),
      this.db
        .select({
          designationId: designation_branches.designation_id,
          branchId: designation_branches.branch_id,
        })
        .from(designation_branches)
        .where(eq(designation_branches.organization_id, organizationId)),
      this.db
        .select({
          designationId: designation_departments.designation_id,
          departmentId: designation_departments.department_id,
        })
        .from(designation_departments)
        .where(eq(designation_departments.organization_id, organizationId)),
    ]);

    return {
      branches: branchRows,
      departments: departmentRows,
      designations: designationRows.map((d) => ({
        ...d,
        branchIds: designationBranchRows.filter((l) => l.designationId === d.id).map((l) => l.branchId),
        departmentIds: designationDepartmentRows
          .filter((l) => l.designationId === d.id)
          .map((l) => l.departmentId),
      })),
    };
  }

  /**
   * Active employees matching the picker's search and branch / department / designation
   * filters. Returns one short page plus `hasMore`, so the picker never loads the whole directory.
   */
  async searchEmployees(
    organizationId: string,
    branchScope: string[] | null,
    query: SearchEmployeesQueryDto
  ) {
    const pattern = query.search?.trim() ? toLikePattern(query.search) : null;
    // The asked branch, kept within the person's branches.
    const branchIds = !query.branchId
      ? branchScope
      : branchScope && !branchScope.includes(query.branchId)
        ? []
        : [query.branchId];

    const rows = await this.db
      .select({
        id: employees.id,
        employeeCode: employees.employee_code,
        firstName: employees.first_name,
        lastName: employees.last_name,
        branchName: branches.name,
        departmentName: departments.name,
      })
      .from(employees)
      .innerJoin(branches, eq(employees.branch_id, branches.id))
      .innerJoin(departments, eq(employees.department_id, departments.id))
      .where(
        and(
          eq(employees.organization_id, organizationId),
          eq(employees.status, "ACTIVE"),
          inIds(employees.branch_id, branchIds),
          query.departmentId ? eq(employees.department_id, query.departmentId) : undefined,
          query.designationId ? eq(employees.designation_id, query.designationId) : undefined,
          pattern
            ? sql`(concat_ws(' ', ${employees.first_name}, ${employees.last_name}) ILIKE ${pattern} OR ${employees.employee_code} ILIKE ${pattern})`
            : undefined
        )
      )
      .orderBy(asc(employees.first_name), asc(employees.id))
      .limit(EMPLOYEE_SEARCH_LIMIT + 1);

    return {
      items: rows.slice(0, EMPLOYEE_SEARCH_LIMIT).map(({ firstName, lastName, ...rest }) => ({
        ...rest,
        name: [firstName, lastName].filter(Boolean).join(" "),
      })),
      hasMore: rows.length > EMPLOYEE_SEARCH_LIMIT,
    };
  }

  /** PRIVATE messages go to one employee, PUBLIC ones to branches, departments and designations. */
  private buildAudience(dto: CreateMessageDto): MessageAudience {
    const audience: MessageAudience = {
      branchIds: dto.branchIds ?? [],
      departmentIds: dto.departmentIds ?? [],
      designationIds: dto.designationIds ?? [],
      employeeId: dto.employeeId,
    };
    const orgTargets =
      audience.branchIds.length + audience.departmentIds.length + audience.designationIds.length;

    if (dto.kind === "PRIVATE") {
      if (!audience.employeeId) {
        throw new BadRequestException("A private message needs an employee.");
      }
      if (orgTargets > 0) {
        throw new BadRequestException(
          "A private message targets one employee, not branches, departments or designations."
        );
      }
    } else {
      if (audience.employeeId) {
        throw new BadRequestException("A public message cannot target a single employee.");
      }
      if (orgTargets === 0) {
        throw new BadRequestException(
          "Select at least one branch, department or designation for a public message."
        );
      }
    }
    return audience;
  }

  /**
   * One `message_targets` row per chosen target; the table allows exactly one
   * target column per row.
   */
  private toTargetRows(organizationId: string, audience: MessageAudience) {
    const base = { organization_id: organizationId };
    return [
      ...audience.branchIds.map((id) => ({ ...base, branch_id: id })),
      ...audience.departmentIds.map((id) => ({ ...base, department_id: id })),
      ...audience.designationIds.map((id) => ({ ...base, designation_id: id })),
      ...(audience.employeeId ? [{ ...base, employee_id: audience.employeeId }] : []),
    ];
  }

  /**
   * WHERE conditions shared by the page, count and summary queries. For a Branch Admin only
   * messages delivered to a device in their branch match.
   */
  private conditions(
    organizationId: string,
    branchScope: string[] | null,
    id?: string,
    search?: string
  ) {
    return [
      eq(messages.organization_id, organizationId),
      id ? eq(messages.id, id) : undefined,
      search?.trim() ? sql`${messages.content} ILIKE ${toLikePattern(search)}` : undefined,
      inIds(devices.branch_id, branchScope),
    ];
  }

  /** One grouped query: a page of messages with their delivery counts. */
  private findRows(conditions: MessageConditions, window: { limit: number; offset: number }) {
    const countWhere = (status: string) =>
      sql<number>`(count(${message_deliveries.id}) filter (where ${message_deliveries.status} = ${status}))::int`;

    return this.db
      .select({
        id: messages.id,
        kind: messages.kind,
        content: messages.content,
        startsAt: messages.starts_at,
        durationMinutes: messages.duration_minutes,
        createdAt: messages.created_at,
        total: sql<number>`count(${message_deliveries.id})::int`,
        pending: countWhere("PENDING"),
        sent: countWhere("SENT"),
        failed: countWhere("FAILED"),
      })
      .from(messages)
      .leftJoin(message_deliveries, eq(message_deliveries.message_id, messages.id))
      .leftJoin(devices, eq(message_deliveries.device_id, devices.id))
      .where(and(...conditions))
      .groupBy(messages.id)
      // id breaks ties so pages never overlap or skip rows
      .orderBy(desc(messages.created_at), desc(messages.id))
      .limit(window.limit)
      .offset(window.offset);
  }

  /** Number of distinct messages matching the conditions, for the pager. */
  private async countMessages(conditions: MessageConditions): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<number>`count(distinct ${messages.id})::int` })
      .from(messages)
      .leftJoin(message_deliveries, eq(message_deliveries.message_id, messages.id))
      .leftJoin(devices, eq(message_deliveries.device_id, devices.id))
      .where(and(...conditions));
    return row.total;
  }

  /** Totals for the summary tiles across every message in scope, not just the current page. */
  private async getSummary(organizationId: string, branchScope: string[] | null) {
    const [row] = await this.db
      .select({
        total: sql<number>`count(distinct ${messages.id})::int`,
        active: sql<number>`(count(distinct ${messages.id}) filter (where ${messages.starts_at} <= now() and ${messages.starts_at} + ${messages.duration_minutes} * interval '1 minute' > now()))::int`,
        pendingDeliveries: sql<number>`(count(${message_deliveries.id}) filter (where ${message_deliveries.status} = 'PENDING'))::int`,
        failedDeliveries: sql<number>`(count(${message_deliveries.id}) filter (where ${message_deliveries.status} = 'FAILED'))::int`,
      })
      .from(messages)
      .leftJoin(message_deliveries, eq(message_deliveries.message_id, messages.id))
      .leftJoin(devices, eq(message_deliveries.device_id, devices.id))
      .where(and(...this.conditions(organizationId, branchScope)));
    return row;
  }

  /** Adds target names (one query for the whole page) and the derived lifecycle status. */
  private async toItems(organizationId: string, rows: MessageRow[]) {
    const targetsByMessage = await this.loadTargets(
      organizationId,
      rows.map((r) => r.id)
    );
    const now = new Date();

    return rows.map(({ total, pending, sent, failed, ...row }) => ({
      ...row,
      endsAt: getMessageEndsAt(row.startsAt, row.durationMinutes),
      status: getMessageStatus(row.startsAt, row.durationMinutes, now),
      delivery: { total, pending, sent, failed },
      targets: targetsByMessage.get(row.id) ?? [],
    }));
  }

  /** Target names for a whole page of messages in one query (no N+1). */
  private async loadTargets(organizationId: string, messageIds: string[]) {
    const byMessage = new Map<string, TargetItem[]>();
    if (messageIds.length === 0) return byMessage;

    const rows = await this.db
      .select({
        messageId: message_targets.message_id,
        branchId: message_targets.branch_id,
        branchName: branches.name,
        departmentId: message_targets.department_id,
        departmentName: departments.name,
        designationId: message_targets.designation_id,
        designationName: designations.name,
        employeeId: message_targets.employee_id,
        firstName: employees.first_name,
        lastName: employees.last_name,
      })
      .from(message_targets)
      .leftJoin(branches, eq(message_targets.branch_id, branches.id))
      .leftJoin(departments, eq(message_targets.department_id, departments.id))
      .leftJoin(designations, eq(message_targets.designation_id, designations.id))
      .leftJoin(employees, eq(message_targets.employee_id, employees.id))
      .where(
        and(
          eq(message_targets.organization_id, organizationId),
          inArray(message_targets.message_id, messageIds)
        )
      );

    for (const row of rows) {
      const target = this.toTargetItem(row);
      if (!target) continue;
      const list = byMessage.get(row.messageId) ?? [];
      list.push(target);
      byMessage.set(row.messageId, list);
    }
    return byMessage;
  }

  /** Turns the single filled target column of a row into a labelled target. */
  private toTargetItem(row: {
    branchId: string | null;
    branchName: string | null;
    departmentId: string | null;
    departmentName: string | null;
    designationId: string | null;
    designationName: string | null;
    employeeId: string | null;
    firstName: string | null;
    lastName: string | null;
  }): TargetItem | null {
    if (row.branchId) return { type: "BRANCH", id: row.branchId, name: row.branchName ?? "" };
    if (row.departmentId) {
      return { type: "DEPARTMENT", id: row.departmentId, name: row.departmentName ?? "" };
    }
    if (row.designationId) {
      return { type: "DESIGNATION", id: row.designationId, name: row.designationName ?? "" };
    }
    if (row.employeeId) {
      const name = [row.firstName, row.lastName].filter(Boolean).join(" ");
      return { type: "EMPLOYEE", id: row.employeeId, name };
    }
    return null;
  }
}
