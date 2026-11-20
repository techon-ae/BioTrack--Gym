import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { randomBytes } from "crypto";
import * as bcrypt from "bcryptjs";
import { devices, branches, punches, eq, and, sql, asc } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { inIds } from "../../common/scope/scope-filter";
import { DeviceUsersService } from "../device-users/device-users.service";
import { DeviceLiveStatus } from "../device-sync/device-sync-signal";
import { CreateDeviceDto, UpdateDeviceDto, type DeviceType } from "./dto";

/** PULL devices are read by the worker with the ZKTeco driver; PUSH devices use the generic JSON endpoint. */
/** PULL: the server reads the device. PUSH: the device sends to us (Timmy: it connects to our WebSocket). */
const protocolFor = (mode: "PUSH" | "PULL", brand: "ZKTECO" | "TIMMY" = "ZKTECO") =>
  brand === "TIMMY" ? (mode === "PULL" ? "TIMMY_HTTP" : "TIMMY_WS") : mode === "PULL" ? "ZKTECO_PULL" : "GENERIC_JSON";

/**
 * A ZKTeco push machine becomes ZKTECO_ADMS once it polls /iclock. Saving the device form (ZKTeco,
 * device sends) must not turn it back into GENERIC_JSON, or user sync waits for the next poll.
 */
const keepAdms = (current: string, next: string) =>
  current === "ZKTECO_ADMS" && next === "GENERIC_JSON" ? current : next;

/** The one protocol that authenticates with the device secret (POST /api/device/punches). */
const SECRET_PROTOCOL = "GENERIC_JSON";

type DeviceRole = "REGISTRATION" | "ATTENDANCE";

const typeToRoles = (t: DeviceType): DeviceRole[] =>
  t === "BOTH" ? ["REGISTRATION", "ATTENDANCE"] : [t];

const rolesToType = (roles: DeviceRole[] | null): DeviceType => {
  const r = roles ?? [];
  if (r.includes("REGISTRATION") && r.includes("ATTENDANCE")) return "BOTH";
  if (r.includes("REGISTRATION")) return "REGISTRATION";
  return "ATTENDANCE";
};

@Injectable()
export class DevicesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly deviceUsers: DeviceUsersService,
    private readonly live: DeviceLiveStatus
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  private async assertActiveBranch(organizationId: string, branchId: string) {
    const [branch] = await this.db
      .select({ id: branches.id })
      .from(branches)
      .where(
        and(
          eq(branches.id, branchId),
          eq(branches.organization_id, organizationId),
          eq(branches.is_active, true)
        )
      )
      .limit(1);
    if (!branch) {
      throw new BadRequestException("Selected branch does not exist or is inactive.");
    }
  }

  private async assertUnique(
    organizationId: string,
    fields: { name?: string; serialNumber?: string },
    excludeId?: string
  ) {
    if (fields.name !== undefined) {
      const rows = await this.db
        .select({ id: devices.id })
        .from(devices)
        .where(
          and(
            eq(devices.organization_id, organizationId),
            sql`lower(${devices.name}) = lower(${fields.name})`
          )
        );
      if (rows.some((r) => r.id !== excludeId)) {
        throw new ConflictException(`A device named "${fields.name}" already exists.`);
      }
    }
    if (fields.serialNumber !== undefined) {
      const rows = await this.db
        .select({ id: devices.id })
        .from(devices)
        .where(eq(devices.serial_number, fields.serialNumber));
      if (rows.some((r) => r.id !== excludeId)) {
        throw new ConflictException(
          `A device with serial number "${fields.serialNumber}" is already registered.`
        );
      }
    }
  }

  private assertBranchInScope(branchScope: string[] | null | undefined, branchId: string) {
    if (branchScope && !branchScope.includes(branchId)) {
      throw new ForbiddenException("Your data access does not let you manage devices in this branch.");
    }
  }

  private findRows(organizationId: string, id?: string, branchScope?: string[] | null) {
    return this.db
      .select({
        id: devices.id,
        name: devices.name,
        serialNumber: devices.serial_number,
        ipAddress: devices.ip_address,
        branchId: devices.branch_id,
        branchName: branches.name,
        roles: devices.roles,
        lastSeenAt: devices.last_seen_at,
        connectionMode: devices.connection_mode,
        port: devices.port,
        protocol: devices.protocol,
        hasDevicePassword: sql<boolean>`${devices.device_password} is not null`,
        importUsers: devices.import_users,
        lastSyncAt: devices.last_sync_at,
        lastSyncError: devices.last_sync_error,
        isActive: devices.is_active,
        createdAt: devices.created_at,
      })
      .from(devices)
      .innerJoin(branches, eq(devices.branch_id, branches.id))
      .where(
        and(
          eq(devices.organization_id, organizationId),
          id ? eq(devices.id, id) : undefined,
          inIds(devices.branch_id, branchScope ?? null)
        )
      )
      .orderBy(asc(devices.name));
  }

  private toItem(row: Awaited<ReturnType<DevicesService["findRows"]>>[number]) {
    const { roles, ...rest } = row;
    // liveOnline: true / false when this server holds (or lost) a live link to the device, null when it cannot tell.
    return { ...rest, deviceType: rolesToType(roles as DeviceRole[] | null), liveOnline: this.live.isOnline(row.id) };
  }

  async list(organizationId: string, branchScope: string[] | null = null) {
    const rows = await this.findRows(organizationId, undefined, branchScope);
    return rows.map((r) => this.toItem(r));
  }

  async create(organizationId: string, dto: CreateDeviceDto, branchScope: string[] | null = null) {
    this.assertBranchInScope(branchScope, dto.branchId);
    const name = dto.name.trim();
    const serialNumber = dto.serialNumber.trim();
    await this.assertActiveBranch(organizationId, dto.branchId);
    if ((dto.connectionMode ?? "PUSH") === "PULL" && !dto.ipAddress?.trim()) {
      throw new BadRequestException("A device the server reads needs its IP address.");
    }
    await this.assertUnique(organizationId, { name, serialNumber });

    // Shown to the admin once; only the hash is stored.
    const secret = this.newSecret();
    const [created] = await this.db
      .insert(devices)
      .values({
        organization_id: organizationId,
        branch_id: dto.branchId,
        name,
        serial_number: serialNumber,
        ip_address: dto.ipAddress?.trim() || null,
        connection_mode: dto.connectionMode ?? "PUSH",
        protocol: protocolFor(dto.connectionMode ?? "PUSH", dto.brand),
        ...(dto.devicePassword && { device_password: dto.devicePassword }),
        ...(dto.port !== undefined && { port: dto.port }),
        ...(dto.importUsers !== undefined && { import_users: dto.importUsers }),
        roles: typeToRoles(dto.deviceType),
        secret_hash: await bcrypt.hash(secret, 10),
        secret_rotated_at: new Date(),
        is_active: true,
      })
      .returning({ id: devices.id });

    const [row] = await this.findRows(organizationId, created.id, branchScope);
    // Only a device that pushes to the JSON endpoint signs in with the secret; Timmy terminals and
    // devices the server reads never use it, so it is not shown for them.
    const usesSecret = protocolFor(dto.connectionMode ?? "PUSH", dto.brand) === SECRET_PROTOCOL;
    return { message: `Device "${name}" registered.`, device: this.toItem(row), ...(usesSecret && { secret }) };
  }

  private newSecret() {
    return randomBytes(24).toString("base64url");
  }

  /** Issues a new secret (old one stops working at once); returned once, stored as a hash. */
  async rotateSecret(organizationId: string, id: string, branchScope: string[] | null = null) {
    const secret = this.newSecret();
    const [updated] = await this.db
      .update(devices)
      .set({ secret_hash: await bcrypt.hash(secret, 10), secret_rotated_at: new Date(), updated_at: new Date() })
      .where(
        and(
          eq(devices.id, id),
          eq(devices.organization_id, organizationId),
          eq(devices.protocol, SECRET_PROTOCOL),
          inIds(devices.branch_id, branchScope ?? null)
        )
      )
      .returning({ id: devices.id, name: devices.name });
    if (!updated) {
      const [exists] = await this.db
        .select({ id: devices.id })
        .from(devices)
        .where(and(eq(devices.id, id), eq(devices.organization_id, organizationId), inIds(devices.branch_id, branchScope ?? null)));
      if (exists) throw new BadRequestException("This device does not use a secret: only a device that pushes punches to the JSON endpoint does.");
    }
    if (!updated) throw new NotFoundException("Device not found in this organization.");
    return { message: `New secret issued for "${updated.name}". Copy it now; it is not shown again.`, secret };
  }

  async update(
    organizationId: string,
    id: string,
    dto: UpdateDeviceDto,
    branchScope: string[] | null = null
  ) {
    const [existing] = await this.db
      .select({ id: devices.id, protocol: devices.protocol, connectionMode: devices.connection_mode, ipAddress: devices.ip_address })
      .from(devices)
      .where(
        and(
          eq(devices.id, id),
          eq(devices.organization_id, organizationId),
          inIds(devices.branch_id, branchScope ?? null)
        )
      )
      .limit(1);
    if (!existing) throw new NotFoundException("Device not found in this organization.");
    if (dto.branchId) this.assertBranchInScope(branchScope, dto.branchId);

    const name = dto.name?.trim();
    const serialNumber = dto.serialNumber?.trim();
    if (dto.branchId) await this.assertActiveBranch(organizationId, dto.branchId);
    await this.assertUnique(organizationId, { name, serialNumber }, id);
    const finalIp = dto.ipAddress !== undefined ? dto.ipAddress.trim() : existing.ipAddress;
    if ((dto.connectionMode ?? existing.connectionMode) === "PULL" && !finalIp) {
      throw new BadRequestException("A device the server reads needs its IP address.");
    }

    await this.db
      .update(devices)
      .set({
        ...(name !== undefined && { name }),
        ...(serialNumber !== undefined && { serial_number: serialNumber }),
        ...(dto.ipAddress !== undefined && { ip_address: dto.ipAddress.trim() || null }),
        ...(dto.branchId !== undefined && { branch_id: dto.branchId }),
        ...(dto.deviceType !== undefined && { roles: typeToRoles(dto.deviceType) }),
        ...((dto.connectionMode !== undefined || dto.brand !== undefined) && {
          connection_mode: dto.connectionMode ?? existing.connectionMode,
          protocol: keepAdms(
            existing.protocol,
            protocolFor(
              dto.connectionMode ?? existing.connectionMode,
              dto.brand ?? (existing.protocol.startsWith("TIMMY") ? "TIMMY" : "ZKTECO")
            )
          ),
        }),
        ...(dto.devicePassword && { device_password: dto.devicePassword }),
        ...(dto.port !== undefined && { port: dto.port }),
        ...(dto.importUsers !== undefined && { import_users: dto.importUsers }),
        updated_at: new Date(),
      })
      .where(and(eq(devices.id, id), eq(devices.organization_id, organizationId)));

    // A machine moved to another branch (or switched mode) holds a different set of people.
    if (dto.branchId !== undefined || dto.connectionMode !== undefined) {
      await this.deviceUsers.planDevice(this.db, organizationId, id);
    }

    const [row] = await this.findRows(organizationId, id, branchScope);
    return { message: `Device "${row.name}" updated.`, device: this.toItem(row) };
  }

  async remove(organizationId: string, id: string, branchScope: string[] | null = null) {
    // Punches are append-only and keep their device, so a device with punches cannot be deleted.
    const [used] = await this.db
      .select({ id: punches.id })
      .from(punches)
      .where(and(eq(punches.device_id, id), eq(punches.organization_id, organizationId)))
      .limit(1);
    if (used) {
      throw new ConflictException(
        "This device has collected punches and cannot be deleted. Deactivate it instead."
      );
    }
    const [deleted] = await this.db
      .delete(devices)
      .where(
        and(
          eq(devices.id, id),
          eq(devices.organization_id, organizationId),
          inIds(devices.branch_id, branchScope ?? null)
        )
      )
      .returning({ id: devices.id, name: devices.name });
    if (!deleted) throw new NotFoundException("Device not found in this organization.");
    return { message: `Device "${deleted.name}" deleted.`, id: deleted.id };
  }
}
