import { BadGatewayException, BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { and, asc, desc, device_commands, devices, eq, members, sql, users } from "@biometric/db";
import {
  ZktecoPullDriver, loadDeviceContext, readZkUsers, storePunches, writeZkUsers,
  zkClear, zkRawCommand, zkReadInfo, zkReboot, zkStartEnroll, zkUnlock,
} from "@biometric/punch-core";
import {
  DESTRUCTIVE_COMMANDS, deviceCommandSupport, deviceLinkOf, DEVICE_COMMAND_LABEL, deviceName,
  type DeviceCommandKind,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertBranchesWritable, assertCompanyWide, branchWhere, inIds, scopeOf } from "../../common/scope/scope-filter";
import type { DbOrTx } from "../../common/utils/db-or-tx";
import { DeviceSyncService } from "../device-sync/device-sync.service";
import { TimmyWsService } from "../device-sync/timmy-ws.service";
import { DeviceUsersService } from "../device-users/device-users.service";
import { ADMS_USER_QUERY, type CommandReport, type DeviceCommand } from "../device-push/zk-protocol";
import { PunchEventsService } from "../punches/punch-events.service";
import { auditLine, orgOf, writeAudit } from "../gym-setup/setup-util";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import type { RunDeviceCommandDto } from "./dto/device-commands.dto";

/** A push terminal gets this part number: its command id is `command_seq * 10 + 9`. */
export const DEVICE_COMMAND_PART = 9;
export const isDeviceCommandPart = (part: number) => part === DEVICE_COMMAND_PART;

/** A command given to a push terminal that it never answers is marked failed after this long. */
const NO_ANSWER_AFTER_MS = 5 * 60_000;
/** Most commands given to a push terminal in one poll. */
const CLAIM_BATCH = 5;

export interface DeviceCommandItem {
  id: string;
  kind: DeviceCommandKind;
  label: string;
  state: string;
  result: string | null;
  requestedBy: string | null;
  createdAt: Date;
  finishedAt: Date | null;
}

export interface RunResult {
  id: string;
  state: string;
  message: string;
}

export interface SyncMembersResult {
  message: string;
  devices: { deviceId: string; name: string; ok: boolean; message: string }[];
}

interface TargetDevice {
  id: string;
  name: string;
  branchId: string;
  protocol: string;
  serial: string;
  ip: string | null;
  port: number;
  importUsers: boolean;
}

const text = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Commands sent from the website to a terminal: restart, read info, open door, enrol, import,
 * clear, custom, and the licence record. A terminal the server connects to (TCP) answers at once.
 * A push (ADMS) terminal takes the command on its next poll. Every command is kept with its result,
 * and only the command texts public sources confirm are sent to push terminals (see
 * `deviceCommandSupport` in `@biometric/shared`).
 */
@Injectable()
export class DeviceCommandsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly deviceSync: DeviceSyncService,
    private readonly deviceUsers: DeviceUsersService,
    private readonly punchEvents: PunchEventsService,
    private readonly timmy: TimmyWsService
  ) {}

  private get db() {
    return this.database.db;
  }

  /** The terminal, if it is in this company, not removed, and in a branch the person may change. */
  private async target(user: UserResponseDto, deviceId: string): Promise<TargetDevice> {
    const [row] = await this.db
      .select({
        id: devices.id,
        name: devices.name,
        branchId: devices.branch_id,
        protocol: devices.protocol,
        serial: devices.serial_number,
        ip: devices.ip_address,
        port: devices.port,
        importUsers: devices.import_users,
      })
      .from(devices)
      .where(and(eq(devices.id, deviceId), eq(devices.organization_id, orgOf(user)), sql`${devices.removed_at} IS NULL`));
    if (!row) throw new NotFoundException("Device not found.");
    assertBranchesWritable(scopeOf(user), row.branchId);
    return row;
  }

  async history(user: UserResponseDto, deviceId: string): Promise<DeviceCommandItem[]> {
    const rows = await this.db
      .select({
        id: device_commands.id,
        kind: device_commands.kind,
        state: device_commands.state,
        result: device_commands.result,
        requestedBy: sql<string | null>`COALESCE(${users.email}, ${users.username})`,
        createdAt: device_commands.created_at,
        finishedAt: device_commands.finished_at,
        sentAt: device_commands.sent_at,
      })
      .from(device_commands)
      .innerJoin(devices, eq(devices.id, device_commands.device_id))
      .leftJoin(users, eq(users.id, device_commands.requested_by_user_id))
      .where(and(eq(device_commands.device_id, deviceId), eq(device_commands.organization_id, orgOf(user)), branchWhere(scopeOf(user), devices.branch_id)))
      .orderBy(desc(device_commands.created_at))
      .limit(30);
    const now = Date.now();
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind as DeviceCommandKind,
      label: DEVICE_COMMAND_LABEL[r.kind as DeviceCommandKind] ?? r.kind,
      // A push terminal that never answered is shown as failed even before the next poll cleans it up.
      state: r.state === "SENT" && r.sentAt && now - r.sentAt.getTime() > NO_ANSWER_AFTER_MS ? "FAILED" : r.state,
      result: r.state === "SENT" && r.sentAt && now - r.sentAt.getTime() > NO_ANSWER_AFTER_MS ? "The terminal did not answer." : r.result,
      requestedBy: r.requestedBy,
      createdAt: r.createdAt,
      finishedAt: r.finishedAt,
    }));
  }

  async run(user: UserResponseDto, deviceId: string, dto: RunDeviceCommandDto): Promise<RunResult> {
    const device = await this.target(user, deviceId);
    const support = deviceCommandSupport(dto.kind, device.protocol);
    if (!support.ok) throw new BadRequestException(support.reason ?? "This terminal cannot take that command.");
    if (DESTRUCTIVE_COMMANDS.includes(dto.kind) && dto.confirm !== true) {
      throw new BadRequestException("Erasing cannot be undone. Confirm it to go on.");
    }
    if (dto.kind === "CUSTOM") assertCompanyWide(scopeOf(user), "send custom commands");

    if (dto.kind === "EDIT_LICENSE") return this.editLicense(user, device, dto);

    if (device.protocol === "TIMMY_WS") return this.runOnTimmy(user, device, dto);
    const link = deviceLinkOf(device.protocol);
    if (link === "PUSH") return this.queueForPush(user, device, dto);
    return this.runOverTcp(user, device, dto);
  }

  // ── Licence record ──────────────────────────────────────────────────

  private async editLicense(user: UserResponseDto, device: TargetDevice, dto: RunDeviceCommandDto): Promise<RunResult> {
    const params = { licenseNumber: dto.licenseNumber || null, licenseExpiresOn: dto.licenseExpiresOn || null };
    await this.db
      .update(devices)
      .set({ license_number: params.licenseNumber, license_expires_on: params.licenseExpiresOn, updated_at: new Date() })
      .where(and(eq(devices.id, device.id), eq(devices.organization_id, orgOf(user))));
    const message = params.licenseNumber ? `License saved for ${device.name}.` : `License cleared for ${device.name}.`;
    const id = await this.record(user, device, "EDIT_LICENSE", params, "DONE", message);
    return { id, state: "DONE", message };
  }

  // ── Push (ADMS) terminals: queued, taken on the next poll ───────────

  /** The command line a push terminal is given, from the texts that are confirmed. */
  private admsLine(dto: RunDeviceCommandDto): string {
    switch (dto.kind) {
      case "INFO":
        return "INFO";
      case "IMPORT_USERS":
        return ADMS_USER_QUERY;
      case "CUSTOM": {
        const line = dto.line?.trim();
        if (!line) throw new BadRequestException("Type the command to send.");
        return line;
      }
      default:
        throw new BadRequestException("This terminal cannot take that command.");
    }
  }

  private async queueForPush(user: UserResponseDto, device: TargetDevice, dto: RunDeviceCommandDto): Promise<RunResult> {
    const line = this.admsLine(dto);
    const params = dto.kind === "CUSTOM" ? { line } : undefined;
    const id = await this.record(user, device, dto.kind, params, "PENDING", null, line);
    return {
      id,
      state: "PENDING",
      message: `${DEVICE_COMMAND_LABEL[dto.kind]} queued. ${device.name} takes it on its next poll, within about 10 seconds.`,
    };
  }

  /** Called when a push terminal polls: gives it its waiting commands and marks them sent. */
  async claimForPush(db: DbOrTx, deviceId: string): Promise<DeviceCommand[]> {
    const cutoff = new Date(Date.now() - NO_ANSWER_AFTER_MS);
    await db
      .update(device_commands)
      .set({ state: "FAILED", result: "The terminal did not answer.", finished_at: new Date() })
      .where(and(eq(device_commands.device_id, deviceId), eq(device_commands.state, "SENT"), sql`${device_commands.sent_at} < ${cutoff}`));

    const waiting = await db
      .select({ id: device_commands.id })
      .from(device_commands)
      .where(and(eq(device_commands.device_id, deviceId), eq(device_commands.state, "PENDING")))
      .orderBy(asc(device_commands.created_at))
      .limit(CLAIM_BATCH);
    if (waiting.length === 0) return [];
    // Only rows still PENDING are claimed, so two polls at once never give the same command twice.
    const claimed = await db
      .update(device_commands)
      .set({ state: "SENT", sent_at: new Date() })
      .where(and(eq(device_commands.state, "PENDING"), sql`${device_commands.id} IN (${sql.join(waiting.map((w) => sql`${w.id}::uuid`), sql`, `)})`))
      .returning({ seq: device_commands.command_seq, line: device_commands.line });
    return claimed.filter((c) => c.line).map((c) => ({ id: Number(c.seq) * 10 + DEVICE_COMMAND_PART, line: c.line as string }));
  }

  /** The terminal's answers (`ID=<id>&Return=<code>`): 0 or more is done, negative is refused. */
  async recordPushResults(db: DbOrTx, deviceId: string, reports: CommandReport[]): Promise<void> {
    for (const r of reports) {
      if (!isDeviceCommandPart(r.id % 10)) continue;
      const done = r.returnCode >= 0;
      await db
        .update(device_commands)
        .set({
          state: done ? "DONE" : "FAILED",
          result: done ? `The terminal confirmed (code ${r.returnCode}).` : `The terminal refused it (code ${r.returnCode}).`,
          finished_at: new Date(),
        })
        .where(
          and(
            eq(device_commands.device_id, deviceId),
            eq(device_commands.command_seq, Math.floor(r.id / 10)),
            sql`${device_commands.state} IN ('SENT', 'PENDING')`
          )
        );
    }
  }

  // ── Timmy terminals (WebSocket link): open door only ────────────────

  private async runOnTimmy(user: UserResponseDto, device: TargetDevice, dto: RunDeviceCommandDto): Promise<RunResult> {
    const doorNo = dto.doorNo ?? 1;
    const id = await this.record(user, device, dto.kind, { doorNo }, "SENT");
    try {
      const message = await this.timmy.openDoor(device.serial, doorNo);
      await this.finish(id, "DONE", message);
      await this.audit(user, device, dto.kind, "DONE");
      return { id, state: "DONE", message };
    } catch (err) {
      const message = text(err);
      await this.finish(id, "FAILED", message);
      await this.audit(user, device, dto.kind, "FAILED");
      throw new BadGatewayException(message);
    }
  }

  // ── TCP terminals: sent now, answered now ───────────────────────────

  private async runOverTcp(user: UserResponseDto, device: TargetDevice, dto: RunDeviceCommandDto): Promise<RunResult> {
    if (!device.ip) throw new BadRequestException("This terminal has no IP address, so the server cannot reach it.");
    const target = { ip: device.ip, port: device.port };
    const params = this.paramsOf(dto);
    const id = await this.record(user, device, dto.kind, params, "SENT");
    try {
      const message = await this.execute(user, device, target, dto);
      await this.finish(id, "DONE", message);
      await this.audit(user, device, dto.kind, "DONE");
      return { id, state: "DONE", message };
    } catch (err) {
      const message = text(err);
      await this.finish(id, "FAILED", message);
      await this.audit(user, device, dto.kind, "FAILED");
      if (err instanceof BadRequestException || err instanceof NotFoundException) throw err;
      throw new BadGatewayException(message);
    }
  }

  private paramsOf(dto: RunDeviceCommandDto): Record<string, unknown> | undefined {
    switch (dto.kind) {
      case "OPEN_DOOR":
        return { seconds: dto.seconds ?? 5 };
      case "ENROLL":
        return { memberId: dto.memberId, finger: dto.finger };
      case "CUSTOM":
        return { opcode: dto.opcode, dataHex: dto.dataHex?.slice(0, 64) ?? "" };
      default:
        return undefined;
    }
  }

  private async execute(user: UserResponseDto, device: TargetDevice, target: { ip: string; port: number }, dto: RunDeviceCommandDto): Promise<string> {
    switch (dto.kind) {
      case "REBOOT":
        await zkReboot(target);
        return `Restart sent to ${device.name}. It is back in about a minute.`;
      case "INFO": {
        const info = await zkReadInfo(target);
        if (info.version) {
          await this.db.update(devices).set({ firmware_version: info.version.slice(0, 50), updated_at: new Date() }).where(eq(devices.id, device.id));
        }
        const c = info.counters;
        return `Serial ${info.serialNumber ?? "unknown"}, firmware ${info.version ?? "unknown"}. ${c.users}/${c.userCapacity} people, ${c.fingerprints} fingerprints, ${c.faces} faces, ${c.attendance}/${c.attendanceCapacity} attendance logs.`;
      }
      case "OPEN_DOOR": {
        const seconds = dto.seconds ?? 5;
        await zkUnlock(target, seconds);
        return `Door opened for ${seconds} seconds.`;
      }
      case "ENROLL":
        return this.enroll(user, device, target, dto);
      case "CUSTOM": {
        if (!dto.opcode) throw new BadRequestException("Enter the command number.");
        const reply = await zkRawCommand(target, dto.opcode, dto.dataHex ?? "");
        return `Reply code ${reply.code}${reply.dataHex ? `, data ${reply.dataHex}` : ""}.`;
      }
      case "IMPORT_USERS": {
        const found = await readZkUsers(target);
        await this.deviceSync.importUsers(
          { organizationId: orgOf(user), branchId: device.branchId, ip: device.ip ?? "", importUsers: device.importUsers },
          found
        );
        return device.importUsers
          ? `Read ${found.length} people. New ones became members in "Unassigned".`
          : `Read ${found.length} people. Importing is switched off for this terminal, so none were added.`;
      }
      case "IMPORT_LOGS": {
        const ctx = await loadDeviceContext(this.db, device.id);
        if (!ctx) throw new NotFoundException("Device not found.");
        const punches = await new ZktecoPullDriver().fetch(target);
        const result = await storePunches(this.db, ctx, punches, "DEVICE_PULL");
        if (result.saved > 0) this.punchEvents.punchesSaved(orgOf(user));
        return `Read ${punches.length} punches: ${result.saved} new, ${result.duplicates} already saved.`;
      }
      case "CLEAR_ATTENDANCE":
        await zkClear(target, "ATTENDANCE");
        return "Attendance log cleared on the terminal. Punches already saved here are kept.";
      case "CLEAR_ALL":
        await zkClear(target, "ALL");
        return "All data cleared on the terminal: people, fingerprints, faces and logs.";
      default:
        throw new BadRequestException("This terminal cannot take that command.");
    }
  }

  /** The person must exist on the terminal before it can enrol a finger for them, so they are written first. */
  private async enroll(user: UserResponseDto, device: TargetDevice, target: { ip: string; port: number }, dto: RunDeviceCommandDto): Promise<string> {
    if (!dto.memberId) throw new BadRequestException("Pick the member to enrol.");
    if (dto.finger === undefined) throw new BadRequestException("Pick the finger.");
    const [m] = await this.db
      .select({ pin: members.device_pin, first: members.first_name, last: members.last_name, branchId: members.branch_id })
      .from(members)
      .where(and(eq(members.id, dto.memberId), eq(members.organization_id, orgOf(user)), inIds(members.branch_id, scopeOf(user).branchIds)));
    if (!m) throw new NotFoundException("Member not found.");
    await writeZkUsers(target, [{ pin: m.pin, name: deviceName([m.first, m.last].filter(Boolean).join(" ")) }]);
    await zkStartEnroll(target, m.pin, dto.finger);
    return `Enrolment started for User ID ${m.pin}, finger ${dto.finger}. Ask the person to place the finger on ${device.name}.`;
  }

  // ── Sync members to every terminal ──────────────────────────────────

  async syncMembers(user: UserResponseDto): Promise<SyncMembersResult> {
    const org = orgOf(user);
    const list = await this.db
      .select({ id: devices.id, name: devices.name, protocol: devices.protocol })
      .from(devices)
      .where(and(eq(devices.organization_id, org), eq(devices.is_active, true), sql`${devices.removed_at} IS NULL`, inIds(devices.branch_id, scopeOf(user).writableBranchIds)))
      .orderBy(asc(devices.name));

    const results: SyncMembersResult["devices"] = [];
    for (const d of list) {
      const link = deviceLinkOf(d.protocol);
      try {
        if (link === "TCP") {
          const s = await this.deviceSync.syncNow(org, d.id);
          results.push({
            deviceId: d.id,
            name: d.name,
            ok: true,
            message: s ? s.note ?? `${s.added} added, ${s.updated} updated${s.failed ? `, ${s.failed} failed` : ""}.` : "This terminal is not read by the server (no IP address).",
          });
        } else if (link === "PUSH") {
          await this.deviceUsers.planDevice(this.db, org, d.id);
          results.push({ deviceId: d.id, name: d.name, ok: true, message: "Queued. The terminal takes the changes on its next poll." });
        } else if (d.protocol === "TIMMY_WS") {
          const message = await this.timmy.syncDeviceNow(d.id);
          results.push({ deviceId: d.id, name: d.name, ok: !message.startsWith("The terminal"), message });
        } else {
          results.push({ deviceId: d.id, name: d.name, ok: true, message: "Skipped: this terminal type is only read." });
        }
      } catch (err) {
        results.push({ deviceId: d.id, name: d.name, ok: false, message: text(err) });
      }
    }
    await writeAudit(this.db, auditLine(user, "DEVICES_SYNCED", "devices", org, { devices: results.length, failed: results.filter((r) => !r.ok).length }));
    const failed = results.filter((r) => !r.ok).length;
    return {
      message: list.length === 0 ? "There are no devices to sync." : failed ? `Synced ${list.length - failed} of ${list.length} devices. ${failed} failed.` : `Synced ${list.length} device${list.length === 1 ? "" : "s"}.`,
      devices: results,
    };
  }

  // ── Records ─────────────────────────────────────────────────────────

  private async record(
    user: UserResponseDto,
    device: TargetDevice,
    kind: DeviceCommandKind,
    params: Record<string, unknown> | undefined,
    state: "PENDING" | "SENT" | "DONE",
    result: string | null = null,
    line: string | null = null
  ): Promise<string> {
    const now = new Date();
    const [row] = await this.db
      .insert(device_commands)
      .values({
        organization_id: orgOf(user),
        device_id: device.id,
        kind,
        params: params ?? null,
        state,
        line,
        result,
        requested_by_user_id: user.id,
        sent_at: state === "SENT" ? now : null,
        finished_at: state === "DONE" ? now : null,
      })
      .returning({ id: device_commands.id });
    if (state !== "SENT") await this.audit(user, device, kind, state);
    return row.id;
  }

  private finish(id: string, state: "DONE" | "FAILED", result: string) {
    return this.db.update(device_commands).set({ state, result: result.slice(0, 1000), finished_at: new Date() }).where(eq(device_commands.id, id));
  }

  private audit(user: UserResponseDto, device: TargetDevice, kind: DeviceCommandKind, state: string) {
    return writeAudit(this.db, auditLine(user, "DEVICE_COMMAND", "devices", device.id, { kind, state, device: device.name }));
  }
}
