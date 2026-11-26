import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException, OnModuleDestroy } from "@nestjs/common";
import { loadDeviceContext, storePunches } from "@biometric/punch-core";
import {
  branches,
  devices,
  employee_photos,
  employees,
  message_deliveries,
  message_targets,
  messages,
  runWithTenant,
  and,
  asc,
  eq,
  inArray,
  sql,
} from "@biometric/db";
import { EMPLOYEE_PHOTO_MAX_BYTES } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { DeviceUsersService, isUserPart } from "../device-users/device-users.service";
import { PunchEventsService } from "../punches/punch-events.service";
import { DeviceSyncService } from "../device-sync/device-sync.service";
import { DeviceLiveStatus } from "../device-sync/device-sync-signal";
import {
  ADMS_USER_QUERY,
  parseAttLog,
  parsePhotoUploads,
  parseUserUploads,
  userQueryCommandId,
  buildHandshake,
  buildSmsCommands,
  formatCommandLines,
  fromCommandId,
  lastPartOf,
  type CommandReport,
  type DeviceCommand,
  POLL_INTERVAL_SECONDS,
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
/** A push machine asks for commands every few seconds: three missed polls mean it is gone. */
const OFFLINE_AFTER_MS = 3 * POLL_INTERVAL_SECONDS * 1000;

@Injectable()
export class DevicePushService implements OnModuleDestroy {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly deviceUsers: DeviceUsersService,
    private readonly punchEvents: PunchEventsService,
    private readonly deviceSync: DeviceSyncService,
    private readonly live: DeviceLiveStatus
  ) {}

  /** Marks a machine offline when it stops calling. Per API process, like the live status itself. */
  private readonly offlineTimers = new Map<string, NodeJS.Timeout>();

  onModuleDestroy() {
    for (const timer of this.offlineTimers.values()) clearTimeout(timer);
    this.offlineTimers.clear();
  }

  /** Online while the machine keeps calling; offline once it has missed several polls. */
  private markOnline(deviceId: string, organizationId: string) {
    clearTimeout(this.offlineTimers.get(deviceId));
    const timer = setTimeout(() => {
      this.offlineTimers.delete(deviceId);
      this.live.set(deviceId, organizationId, false);
    }, OFFLINE_AFTER_MS);
    timer.unref();
    this.offlineTimers.set(deviceId, timer);
    this.live.set(deviceId, organizationId, true);
  }

  /** When each machine was last asked for its user list (per API process; it is asked again after a restart). */
  private readonly userQueriedAt = new Map<string, number>();

  private readonly log = new Logger(DevicePushService.name);

  private get db() {
    return this.databaseService.db;
  }

  /** Finds the active device with this serial number and records that it was just seen. */
  async authenticate(serialNumber: string | undefined): Promise<AuthenticatedDevice> {
    const sn = serialNumber?.trim();
    if (!sn || sn.length > 100) throw new BadRequestException("Missing or invalid device serial number.");

    const [device] = await this.db
      .select({ id: devices.id, organizationId: devices.organization_id, syncUsers: devices.sync_users })
      .from(devices)
      .where(and(eq(devices.serial_number, sn), eq(devices.is_active, true), sql`${devices.removed_at} IS NULL`))
      .limit(1);
    if (!device) throw new NotFoundException("Unknown device.");

    // Only ZKTeco ADMS machines call these routes, so record that this one speaks it: the PIN
    // rules for its user list depend on the brand (packages/shared/src/pins.ts). Employees are
    // sent to ADMS machines automatically (there is no switch in the app), so the first poll
    // turns user sync on and queues everyone of the machine's branch.
    await this.db.transaction(async (tx) => {
      await tx
        .update(devices)
        .set({ last_seen_at: new Date(), protocol: "ZKTECO_ADMS", ...(!device.syncUsers && { sync_users: true }) })
        .where(eq(devices.id, device.id));
      if (!device.syncUsers) await this.deviceUsers.planDevice(tx, device.organizationId, device.id);
    });
    this.markOnline(device.id, device.organizationId);

    return { id: device.id, organizationId: device.organizationId, serialNumber: sn };
  }

  /** First call a device makes: confirms it is registered and tells it how often to poll. */
  async handshake(serialNumber: string | undefined): Promise<string> {
    const device = await this.authenticate(serialNumber);
    const [row] = await this.db
      .select({ timeZone: branches.timezone })
      .from(devices)
      .innerJoin(branches, eq(devices.branch_id, branches.id))
      .where(eq(devices.id, device.id))
      .limit(1);
    return buildHandshake(device.serialNumber, row?.timeZone ?? "UTC");
  }

  /**
   * `POST /iclock/cdata`: the terminal uploads a table. Only ATTLOG (punches) is stored, through
   * the same `storePunches` as every other source. Other tables are acknowledged so the terminal
   * does not resend them. A storage failure answers 503 so the terminal keeps the records and
   * resends; duplicates are ignored by the database.
   */
  async receiveUpload(serialNumber: string | undefined, table: string | undefined, body: unknown): Promise<string> {
    const device = await this.authenticate(serialNumber);
    const kind = table?.toUpperCase();
    if (kind === "BIOPHOTO" || kind === "OPERLOG" || kind === "USERINFO") {
      const saved = await this.savePhotos(device, body);
      await this.importPeople(device, parseUserUploads(body, kind === "USERINFO"));
      return `OK: ${saved}`;
    }
    if (kind !== "ATTLOG") return "OK";

    const { punches, bad } = parseAttLog(body);
    if (bad > 0) {
      const sample = typeof body === "string" ? body.slice(0, 120) : JSON.stringify(body)?.slice(0, 120);
      this.log.warn(`${device.serialNumber}: skipped ${bad} unreadable ATTLOG line(s), e.g. ${sample}`);
    }
    if (punches.length > 0) this.log.log(`${device.serialNumber}: received ${punches.length} punch(es)`);
    if (punches.length === 0 && bad === 0) {
      this.log.warn(`${device.serialNumber}: ATTLOG upload with no readable lines (body type ${typeof body})`);
    }
    if (punches.length === 0) return "OK: 0";

    const ctx = await loadDeviceContext(this.db, device.id);
    if (!ctx || ctx.orgStatus === "CANCELLED") return "OK: 0";
    try {
      const result = await storePunches(this.db, ctx, punches, "DEVICE_PUSH");
      if (result.saved > 0) this.punchEvents.punchesSaved(device.organizationId);
    } catch (err) {
      this.log.warn(`Could not store punches from ${device.serialNumber}: ${err instanceof Error ? err.message : err}`);
      throw new ServiceUnavailableException("Could not store punches.");
    }
    return `OK: ${punches.length}`;
  }

  /** The answer to our user query (`POST /iclock/querydata`): the machine's people. */
  async receiveUserTable(serialNumber: string | undefined, body: unknown): Promise<string> {
    const device = await this.authenticate(serialNumber);
    const users = parseUserUploads(body, true);
    this.log.log(`${device.serialNumber}: user list answer with ${users.length} people`);
    await this.importPeople(device, users);
    return "OK";
  }

  /** Machine -> app people: unknown ones become employees while the device's import switch is on. Failures are logged, never fatal. */
  private async importPeople(device: AuthenticatedDevice, users: ReturnType<typeof parseUserUploads>) {
    if (users.length === 0) return;
    try {
      const [row] = await this.db
        .select({ branchId: devices.branch_id, importUsers: devices.import_users })
        .from(devices)
        .where(eq(devices.id, device.id))
        .limit(1);
      if (!row) return;
      await runWithTenant(device.organizationId, () =>
        this.deviceSync.importUsers(
          { organizationId: device.organizationId, branchId: row.branchId, ip: device.serialNumber, importUsers: row.importUsers },
          users
        )
      );
    } catch (err) {
      this.log.warn(`Could not import people from ${device.serialNumber}: ${err instanceof Error ? err.message : err}`);
    }
  }

  /** Asks a machine for its user list when import is on: once after start, then every 30 minutes. */
  private async userQueryFor(device: AuthenticatedDevice): Promise<DeviceCommand[]> {
    const last = this.userQueriedAt.get(device.id) ?? 0;
    if (Date.now() - last < 30 * 60_000) return [];
    const [row] = await this.db.select({ importUsers: devices.import_users }).from(devices).where(eq(devices.id, device.id)).limit(1);
    this.userQueriedAt.set(device.id, Date.now());
    return row?.importUsers ? [{ id: userQueryCommandId(), line: ADMS_USER_QUERY }] : [];
  }

  /**
   * Machine -> app faces: a face photo enrolled on the terminal becomes the employee's photo when
   * they have none yet (an existing photo is never replaced, as with Timmy). The machine is marked
   * as already holding it, so it is not sent back. Unknown PINs are skipped. Failures are logged and
   * acknowledged: a photo is not worth making the terminal resend its whole log.
   */
  private async savePhotos(device: AuthenticatedDevice, body: unknown): Promise<number> {
    const photos = parsePhotoUploads(body, EMPLOYEE_PHOTO_MAX_BYTES);
    if (photos.length === 0) return 0;
    let saved = 0;
    try {
      await runWithTenant(device.organizationId, async () => {
        for (const p of photos) {
          const [emp] = await this.db
            .select({ id: employees.id })
            .from(employees)
            .where(and(eq(employees.organization_id, device.organizationId), eq(employees.device_pin, p.pin)))
            .limit(1);
          if (!emp) continue;
          const inserted = await this.db
            .insert(employee_photos)
            .values({ employee_id: emp.id, organization_id: device.organizationId, content_type: "image/jpeg", data: p.data })
            .onConflictDoNothing()
            .returning({ id: employee_photos.employee_id });
          if (inserted.length > 0) {
            saved += 1;
            await this.deviceUsers.markPhotoOnMachine(this.db, device.id, emp.id);
          }
        }
      });
    } catch (err) {
      this.log.warn(`Could not keep face photos from ${device.serialNumber}: ${err instanceof Error ? err.message : err}`);
    }
    if (saved > 0) this.log.log(`Kept ${saved} face photo(s) from terminal ${device.serialNumber}`);
    return saved;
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
    commands.push(...(await this.userQueryFor(device)));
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
