import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { randomBytes } from "crypto";
import * as bcrypt from "bcryptjs";
import { areas, devices, device_users, audit_logs, branches, punches, eq, and, sql, asc, organizations, type Database } from "@biometric/db";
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

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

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
            sql`lower(${devices.name}) = lower(${fields.name})`,
            sql`${devices.removed_at} IS NULL`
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
        .where(and(eq(devices.serial_number, fields.serialNumber), sql`${devices.removed_at} IS NULL`));
      if (rows.some((r) => r.id !== excludeId)) {
        throw new ConflictException(
          `A device with serial number "${fields.serialNumber}" is already registered.`
        );
      }
    }
  }

  /** The area must be in this company and in the device's branch. */
  private async assertAreaFits(organizationId: string, areaId: string, branchId: string) {
    const [a] = await this.db
      .select({ branchId: areas.branch_id })
      .from(areas)
      .where(and(eq(areas.id, areaId), eq(areas.organization_id, organizationId)));
    if (!a) throw new NotFoundException("Area not found.");
    if (a.branchId !== branchId) throw new BadRequestException("The area is in another branch.");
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
        branchTimeZone: branches.timezone,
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
        areaId: devices.area_id,
        areaName: areas.name,
        licenseNumber: devices.license_number,
        licenseExpiresOn: devices.license_expires_on,
        createdAt: devices.created_at,
      })
      .from(devices)
      .innerJoin(branches, eq(devices.branch_id, branches.id))
      .leftJoin(areas, eq(areas.id, devices.area_id))
      .where(
        and(
          eq(devices.organization_id, organizationId),
          sql`${devices.removed_at} IS NULL`,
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

  async create(organizationId: string, dto: CreateDeviceDto, branchScope: string[] | null = null, actorId?: string) {
    this.assertBranchInScope(branchScope, dto.branchId);
    const name = dto.name.trim();
    const serialNumber = dto.serialNumber.trim();
    await this.assertActiveBranch(organizationId, dto.branchId);
    if ((dto.connectionMode ?? "PUSH") === "PULL" && !dto.ipAddress?.trim()) {
      throw new BadRequestException("A device the server reads needs its IP address.");
    }
    await this.assertUnique(organizationId, { name, serialNumber });
    if (dto.areaId) await this.assertAreaFits(organizationId, dto.areaId, dto.branchId);

    // Shown to the admin once; only the hash is stored.
    const secret = this.newSecret();
    const values = {
      branch_id: dto.branchId,
      name,
      ip_address: dto.ipAddress?.trim() || null,
      connection_mode: dto.connectionMode ?? "PUSH",
      protocol: protocolFor(dto.connectionMode ?? "PUSH", dto.brand),
      ...(dto.devicePassword && { device_password: dto.devicePassword }),
      ...(dto.port !== undefined && { port: dto.port }),
      ...(dto.importUsers !== undefined && { import_users: dto.importUsers }),
      ...(dto.areaId && { area_id: dto.areaId }),
      roles: typeToRoles(dto.deviceType),
      secret_hash: await bcrypt.hash(secret, 10),
      secret_rotated_at: new Date(),
      is_active: true,
    };

    // The same terminal registered again after it was removed: bring its record back, so its punches
    // stay under one device and the terminal's stored punches are not saved a second time.
    const [removed] = await this.db
      .select({ id: devices.id })
      .from(devices)
      .where(
        and(
          eq(devices.organization_id, organizationId),
          eq(devices.serial_number, serialNumber),
          sql`${devices.removed_at} IS NOT NULL`
        )
      )
      .orderBy(sql`${devices.removed_at} DESC`)
      .limit(1);

    const deviceId = await this.db.transaction(async (tx) => {
      await this.assertWithinPlan(tx, organizationId);
      if (!removed) {
        const [created] = await tx
          .insert(devices)
          .values({ organization_id: organizationId, serial_number: serialNumber, ...values })
          .returning({ id: devices.id });
        return created.id;
      }
      await tx
        .update(devices)
        .set({ ...values, removed_at: null, last_sync_error: null, pull_lease_until: null, sync_users: false, updated_at: new Date() })
        .where(and(eq(devices.id, removed.id), eq(devices.organization_id, organizationId)));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actorId ?? null,
        action: "DEVICE_RESTORED",
        entity: "devices",
        entity_id: removed.id,
        details: { name, serialNumber },
      });
      return removed.id;
    });

    const [row] = await this.findRows(organizationId, deviceId, branchScope);
    // Only a device that pushes to the JSON endpoint signs in with the secret; Timmy terminals and
    // devices the server reads never use it, so it is not shown for them.
    const usesSecret = protocolFor(dto.connectionMode ?? "PUSH", dto.brand) === SECRET_PROTOCOL;
    const message = removed
      ? `Device "${name}" registered again. Its earlier punches are back under it.`
      : `Device "${name}" registered.`;
    return { message, device: this.toItem(row), restored: Boolean(removed), ...(usesSecret && { secret }) };
  }

  /** The company's plan limit on registered devices. The company row is locked until the device is saved. */
  private async assertWithinPlan(tx: Tx, organizationId: string) {
    const [company] = await tx
      .select({ max: organizations.max_devices })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .for("update");
    if (company?.max == null) return;
    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(devices)
      .where(and(eq(devices.organization_id, organizationId), sql`${devices.removed_at} IS NULL`));
    if (count >= company.max) {
      throw new BadRequestException(`Your company allows ${company.max} device${company.max === 1 ? "" : "s"}. Remove one, or ask your BioTrack Gym provider to raise the limit.`);
    }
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
    input: UpdateDeviceDto,
    branchScope: string[] | null = null
  ) {
    // Nothing about a device can be set to null; a null means "leave it".
    const dto = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null)) as UpdateDeviceDto;
    const [existing] = await this.db
      .select({ id: devices.id, protocol: devices.protocol, connectionMode: devices.connection_mode, ipAddress: devices.ip_address, branchId: devices.branch_id, areaId: devices.area_id })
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
    // An empty area clears it. The area (new or kept) must be in the device's final branch.
    const finalBranchId = dto.branchId ?? existing.branchId;
    const finalAreaId = dto.areaId !== undefined ? dto.areaId || null : existing.areaId;
    if (finalAreaId && (dto.areaId || dto.branchId)) await this.assertAreaFits(organizationId, finalAreaId, finalBranchId);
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
        ...((dto.areaId !== undefined || dto.branchId !== undefined) && { area_id: finalAreaId }),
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

  /**
   * Deletes a device. One that has collected punches is removed instead: punches are append-only and
   * keep their device, so it stays in the database, hidden and switched off, with its history intact.
   */
  async remove(organizationId: string, id: string, branchScope: string[] | null = null, actorId?: string) {
    const [used] = await this.db
      .select({ id: punches.id })
      .from(punches)
      .where(and(eq(punches.device_id, id), eq(punches.organization_id, organizationId)))
      .limit(1);
    if (used) {
      const removed = await this.db.transaction(async (tx) => {
        const [row] = await tx
          .update(devices)
          .set({ removed_at: new Date(), is_active: false, sync_users: false, pull_lease_until: null, updated_at: new Date() })
          .where(
            and(
              eq(devices.id, id),
              eq(devices.organization_id, organizationId),
              sql`${devices.removed_at} IS NULL`,
              inIds(devices.branch_id, branchScope ?? null)
            )
          )
          .returning({ id: devices.id, name: devices.name, serialNumber: devices.serial_number });
        if (!row) return null;
        // Nothing more is sent to it: forget what was planned for its user list.
        await tx.delete(device_users).where(and(eq(device_users.device_id, id), eq(device_users.organization_id, organizationId)));
        await tx.insert(audit_logs).values({
          organization_id: organizationId,
          user_id: actorId ?? null,
          action: "DEVICE_REMOVED",
          entity: "devices",
          entity_id: id,
          details: { name: row.name, serialNumber: row.serialNumber, keptPunches: true },
        });
        return row;
      });
      if (!removed) throw new NotFoundException("Device not found in this organization.");
      this.live.set(id, organizationId, false);
      return { message: `Device "${removed.name}" removed. Its punches stay in the attendance history.`, id: removed.id };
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
