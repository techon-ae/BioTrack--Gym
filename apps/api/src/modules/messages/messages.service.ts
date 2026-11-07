import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import {
  branches,
  departments,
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
import { CreateMessageDto } from "./dto";
import { MessageAudienceService, type MessageAudience } from "./message-audience.service";
import { getMessageEndsAt, getMessageStatus } from "./messages.utils";

/** The list is bounded; older messages are not returned. */
const LIST_LIMIT = 100;
const PICKER_LIMIT = 1000;

export type TargetType = "BRANCH" | "DEPARTMENT" | "DESIGNATION" | "EMPLOYEE";

export interface TargetItem {
  type: TargetType;
  id: string;
  name: string;
}

type MessageRow = Awaited<ReturnType<MessagesService["findRows"]>>[number];

@Injectable()
export class MessagesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly audience: MessageAudienceService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async list(organizationId: string, branchScope: string | null = null) {
    const rows = await this.findRows(organizationId, branchScope);
    return this.toItems(organizationId, rows);
  }

  async getOne(organizationId: string, id: string, branchScope: string | null = null) {
    const [row] = await this.findRows(organizationId, branchScope, id);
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
          branchScope ? eq(devices.branch_id, branchScope) : undefined
        )
      )
      .orderBy(asc(branches.name), asc(devices.name));

    return { ...item, deliveries };
  }

  async create(
    organizationId: string,
    userId: string,
    dto: CreateMessageDto,
    branchScope: string | null = null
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

  async remove(organizationId: string, id: string, branchScope: string | null = null) {
    const [row] = await this.findRows(organizationId, branchScope, id);
    if (!row) throw new NotFoundException("Message not found in this organization.");

    if (branchScope) {
      const [outside] = await this.db
        .select({ id: message_deliveries.id })
        .from(message_deliveries)
        .innerJoin(devices, eq(message_deliveries.device_id, devices.id))
        .where(
          and(
            eq(message_deliveries.message_id, id),
            sql`${devices.branch_id} <> ${branchScope}`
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

  /** Choices for the compose form, limited to the caller's branch for Branch Admins. */
  async getOptions(organizationId: string, branchScope: string | null = null) {
    const [branchRows, departmentRows, designationRows, employeeRows] = await Promise.all([
      this.db
        .select({ id: branches.id, name: branches.name })
        .from(branches)
        .where(
          and(
            eq(branches.organization_id, organizationId),
            eq(branches.is_active, true),
            branchScope ? eq(branches.id, branchScope) : undefined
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
            branchScope ? eq(departments.branch_id, branchScope) : undefined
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
          id: employees.id,
          employeeCode: employees.employee_code,
          firstName: employees.first_name,
          lastName: employees.last_name,
          branchId: employees.branch_id,
          departmentId: employees.department_id,
          designationId: employees.designation_id,
        })
        .from(employees)
        .where(
          and(
            eq(employees.organization_id, organizationId),
            eq(employees.status, "ACTIVE"),
            branchScope ? eq(employees.branch_id, branchScope) : undefined
          )
        )
        .orderBy(asc(employees.first_name))
        .limit(PICKER_LIMIT),
    ]);

    return {
      branches: branchRows,
      departments: departmentRows,
      designations: designationRows,
      employees: employeeRows.map(({ firstName, lastName, ...rest }) => ({
        ...rest,
        name: [firstName, lastName].filter(Boolean).join(" "),
      })),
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

  private toTargetRows(organizationId: string, audience: MessageAudience) {
    const base = { organization_id: organizationId };
    return [
      ...audience.branchIds.map((id) => ({ ...base, branch_id: id })),
      ...audience.departmentIds.map((id) => ({ ...base, department_id: id })),
      ...audience.designationIds.map((id) => ({ ...base, designation_id: id })),
      ...(audience.employeeId ? [{ ...base, employee_id: audience.employeeId }] : []),
    ];
  }

  /** One grouped query: messages with their delivery counts. */
  private findRows(organizationId: string, branchScope: string | null, id?: string) {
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
      .where(
        and(
          eq(messages.organization_id, organizationId),
          id ? eq(messages.id, id) : undefined,
          branchScope ? eq(devices.branch_id, branchScope) : undefined
        )
      )
      .groupBy(messages.id)
      .orderBy(desc(messages.created_at))
      .limit(LIST_LIMIT);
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
