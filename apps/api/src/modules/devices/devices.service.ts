import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { devices, branches, eq, and, sql, asc } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { CreateDeviceDto, UpdateDeviceDto, type DeviceType } from "./dto";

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
  constructor(private readonly databaseService: DatabaseService) {}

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

  private assertBranchInScope(branchScope: string | null | undefined, branchId: string) {
    if (branchScope && branchId !== branchScope) {
      throw new ForbiddenException("Branch Admins can only manage devices in their own branch.");
    }
  }

  private findRows(organizationId: string, id?: string, branchScope?: string | null) {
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
        isActive: devices.is_active,
        createdAt: devices.created_at,
      })
      .from(devices)
      .innerJoin(branches, eq(devices.branch_id, branches.id))
      .where(
        and(
          eq(devices.organization_id, organizationId),
          id ? eq(devices.id, id) : undefined,
          branchScope ? eq(devices.branch_id, branchScope) : undefined
        )
      )
      .orderBy(asc(devices.name));
  }

  private toItem(row: Awaited<ReturnType<DevicesService["findRows"]>>[number]) {
    const { roles, ...rest } = row;
    return { ...rest, deviceType: rolesToType(roles as DeviceRole[] | null) };
  }

  async list(organizationId: string, branchScope: string | null = null) {
    const rows = await this.findRows(organizationId, undefined, branchScope);
    return rows.map((r) => this.toItem(r));
  }

  async create(organizationId: string, dto: CreateDeviceDto, branchScope: string | null = null) {
    this.assertBranchInScope(branchScope, dto.branchId);
    const name = dto.name.trim();
    const serialNumber = dto.serialNumber.trim();
    await this.assertActiveBranch(organizationId, dto.branchId);
    await this.assertUnique(organizationId, { name, serialNumber });

    const [created] = await this.db
      .insert(devices)
      .values({
        organization_id: organizationId,
        branch_id: dto.branchId,
        name,
        serial_number: serialNumber,
        ip_address: dto.ipAddress.trim(),
        roles: typeToRoles(dto.deviceType),
        is_active: true,
      })
      .returning({ id: devices.id });

    const [row] = await this.findRows(organizationId, created.id, branchScope);
    return { message: `Device "${name}" registered.`, device: this.toItem(row) };
  }

  async update(
    organizationId: string,
    id: string,
    dto: UpdateDeviceDto,
    branchScope: string | null = null
  ) {
    const [existing] = await this.db
      .select({ id: devices.id })
      .from(devices)
      .where(
        and(
          eq(devices.id, id),
          eq(devices.organization_id, organizationId),
          branchScope ? eq(devices.branch_id, branchScope) : undefined
        )
      )
      .limit(1);
    if (!existing) throw new NotFoundException("Device not found in this organization.");
    if (dto.branchId) this.assertBranchInScope(branchScope, dto.branchId);

    const name = dto.name?.trim();
    const serialNumber = dto.serialNumber?.trim();
    if (dto.branchId) await this.assertActiveBranch(organizationId, dto.branchId);
    await this.assertUnique(organizationId, { name, serialNumber }, id);

    await this.db
      .update(devices)
      .set({
        ...(name !== undefined && { name }),
        ...(serialNumber !== undefined && { serial_number: serialNumber }),
        ...(dto.ipAddress !== undefined && { ip_address: dto.ipAddress.trim() }),
        ...(dto.branchId !== undefined && { branch_id: dto.branchId }),
        ...(dto.deviceType !== undefined && { roles: typeToRoles(dto.deviceType) }),
        updated_at: new Date(),
      })
      .where(and(eq(devices.id, id), eq(devices.organization_id, organizationId)));

    const [row] = await this.findRows(organizationId, id, branchScope);
    return { message: `Device "${row.name}" updated.`, device: this.toItem(row) };
  }

  async remove(organizationId: string, id: string, branchScope: string | null = null) {
    const [deleted] = await this.db
      .delete(devices)
      .where(
        and(
          eq(devices.id, id),
          eq(devices.organization_id, organizationId),
          branchScope ? eq(devices.branch_id, branchScope) : undefined
        )
      )
      .returning({ id: devices.id, name: devices.name });
    if (!deleted) throw new NotFoundException("Device not found in this organization.");
    return { message: `Device "${deleted.name}" deleted.`, id: deleted.id };
  }
}
