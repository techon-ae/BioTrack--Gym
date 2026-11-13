import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  branches,
  devices,
  employees,
  message_deliveries,
  message_targets,
  messages,
  and,
  asc,
  eq,
  inArray,
  sql,
} from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { DeviceUsersService, isUserPart } from "../device-users/device-users.service";
import {
  buildHandshake,
  buildSmsCommands,
  formatCommandLines,
  fromCommandId,
  lastPartOf,
  type CommandReport,
  type DeviceCommand,
} from "./zk-protocol";

/** Deliveries handed to a device per poll, so one poll stays small. */
const DELIVERIES_PER_POLL = 10;

const EXPIRED_ERROR = "Message expired before the device picked it up.";

interface AuthenticatedDevice {
  id: string;
  organizationId: string;
  serialNumber: string;
}

/**
 * Server side of the ZKTeco push protocol. Devices are identified by serial number only
 * (the protocol has no credentials), so every query is scoped to that device's own
 * organization. The `message_deliveries` table is the command queue: PENDING rows are sent
 * on each poll until the device acknowledges them (SENT) or reports an error (FAILED).
 */
@Injectable()
export class DevicePushService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly deviceUsers: DeviceUsersService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** Finds the active device with this serial number and records that it was just seen. */
  async authenticate(serialNumber: string | undefined): Promise<AuthenticatedDevice> {
    const sn = serialNumber?.trim();
    if (!sn || sn.length > 100) throw new BadRequestException("Missing or invalid device serial number.");

    const [device] = await this.db
      .select({ id: devices.id, organizationId: devices.organization_id })
      .from(devices)
      .where(and(eq(devices.serial_number, sn), eq(devices.is_active, true)))
      .limit(1);
    if (!device) throw new NotFoundException("Unknown device.");

    // Only ZKTeco ADMS machines call these routes, so record that this one speaks it: the PIN
    // rules for its user list depend on the brand (packages/shared/src/pins.ts).
    await this.db
      .update(devices)
      .set({ last_seen_at: new Date(), protocol: "ZKTECO_ADMS" })
      .where(eq(devices.id, device.id));

    return { ...device, serialNumber: sn };
  }

  /** First call a device makes: confirms it is registered and tells it how often to poll. */
  async handshake(serialNumber: string | undefined): Promise<string> {
    const device = await this.authenticate(serialNumber);
    return buildHandshake(device.serialNumber);
  }

  /** The `getrequest` reply: commands for this device's pending deliveries, or `OK`. */
  async nextCommands(serialNumber: string | undefined): Promise<string> {
    const device = await this.authenticate(serialNumber);
    await this.failExpiredDeliveries(device);

    const rows = await this.db
      .select({
        commandId: message_deliveries.command_id,
        kind: messages.kind,
        content: messages.content,
        startsAt: messages.starts_at,
        durationMinutes: messages.duration_minutes,
        timeZone: branches.timezone,
        employeePin: employees.device_pin,
      })
      .from(message_deliveries)
      .innerJoin(messages, eq(message_deliveries.message_id, messages.id))
      .innerJoin(devices, eq(message_deliveries.device_id, devices.id))
      .innerJoin(branches, eq(devices.branch_id, branches.id))
      .leftJoin(
        message_targets,
        and(
          eq(message_targets.message_id, messages.id),
          sql`${message_targets.employee_id} IS NOT NULL`
        )
      )
      .leftJoin(employees, eq(message_targets.employee_id, employees.id))
      .where(
        and(
          eq(message_deliveries.device_id, device.id),
          eq(message_deliveries.organization_id, device.organizationId),
          eq(message_deliveries.status, "PENDING")
        )
      )
      .orderBy(asc(message_deliveries.command_id))
      .limit(DELIVERIES_PER_POLL);

    const commands: DeviceCommand[] = [];
    for (const row of rows) {
      if (row.commandId === null) continue;
      try {
        commands.push(...buildSmsCommands({ ...row, commandId: row.commandId }));
      } catch (error) {
        await this.markFailed(device, [row.commandId], (error as Error).message);
      }
    }
    // Then the employee list changes (add, update or remove users on this machine).
    commands.push(...(await this.deviceUsers.claimAdmsCommands(this.db, device.id)));
    return formatCommandLines(commands);
  }

  /**
   * Applies the results a device reports. A failure on any part fails the delivery; success
   * of the last part (commands run in order) completes it. Only PENDING rows change, so a
   * repeated or late report cannot overwrite a final state.
   */
  async recordResults(serialNumber: string | undefined, reports: CommandReport[]): Promise<void> {
    const device = await this.authenticate(serialNumber);
    if (reports.length === 0) return;

    // User-list answers carry parts 5 to 7; messages use 0 and 1.
    await this.deviceUsers.recordAdmsResults(
      this.db,
      device.id,
      reports.filter((r) => isUserPart(r.id % 10))
    );
    const parsed = reports.map((r) => ({ ...r, ...fromCommandId(r.id) })).filter((r) => !isUserPart(r.part));
    if (parsed.length === 0) return;
    const pending = await this.db
      .select({
        id: message_deliveries.id,
        commandId: message_deliveries.command_id,
        kind: messages.kind,
      })
      .from(message_deliveries)
      .innerJoin(messages, eq(message_deliveries.message_id, messages.id))
      .where(
        and(
          eq(message_deliveries.device_id, device.id),
          eq(message_deliveries.organization_id, device.organizationId),
          eq(message_deliveries.status, "PENDING"),
          inArray(
            message_deliveries.command_id,
            parsed.map((r) => r.deliveryCommandId)
          )
        )
      );
    const byCommandId = new Map(pending.map((d) => [d.commandId, d]));

    const sent = new Set<string>();
    const failed = new Map<string, number>();
    for (const report of parsed) {
      const delivery = byCommandId.get(report.deliveryCommandId);
      if (!delivery) continue;
      if (report.returnCode < 0) failed.set(delivery.id, report.returnCode);
      else if (report.part === lastPartOf(delivery.kind)) sent.add(delivery.id);
    }
    for (const id of failed.keys()) sent.delete(id);

    if (sent.size > 0) {
      await this.db
        .update(message_deliveries)
        .set({ status: "SENT", sent_at: new Date(), error: null })
        .where(and(inArray(message_deliveries.id, [...sent]), eq(message_deliveries.status, "PENDING")));
    }
    for (const [id, code] of failed) {
      await this.db
        .update(message_deliveries)
        .set({ status: "FAILED", error: `Device rejected the message (code ${code}).` })
        .where(and(eq(message_deliveries.id, id), eq(message_deliveries.status, "PENDING")));
    }
  }

  /** Pending deliveries whose display window already ended are not worth sending. */
  private async failExpiredDeliveries(device: AuthenticatedDevice) {
    await this.db
      .update(message_deliveries)
      .set({ status: "FAILED", error: EXPIRED_ERROR })
      .where(
        and(
          eq(message_deliveries.device_id, device.id),
          eq(message_deliveries.organization_id, device.organizationId),
          eq(message_deliveries.status, "PENDING"),
          sql`${message_deliveries.message_id} IN (
            SELECT ${messages.id} FROM ${messages}
            WHERE ${messages.starts_at} + ${messages.duration_minutes} * interval '1 minute' <= now()
          )`
        )
      );
  }

  /** Fails the PENDING deliveries with these command ids, e.g. when a command cannot be built. */
  private async markFailed(device: AuthenticatedDevice, commandIds: number[], error: string) {
    await this.db
      .update(message_deliveries)
      .set({ status: "FAILED", error })
      .where(
        and(
          eq(message_deliveries.device_id, device.id),
          eq(message_deliveries.organization_id, device.organizationId),
          eq(message_deliveries.status, "PENDING"),
          inArray(message_deliveries.command_id, commandIds)
        )
      );
  }
}
