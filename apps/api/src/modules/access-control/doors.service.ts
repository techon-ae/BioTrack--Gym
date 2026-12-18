import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { access_timezones, and, areas, asc, branches, devices, doors, eq, sql, subscription_plan_doors } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { assertBranchesWritable, branchWhere, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { DeviceCommandsService } from "../device-commands/device-commands.service";
import type { RunDeviceCommandDto } from "../device-commands/dto/device-commands.dto";
import { auditLine, orgOf, uniqueName, writeAudit } from "../gym-setup/setup-util";
import type { DoorDto, DoorListQueryDto, OpenDoorDto } from "./dto/access-control.dto";

export interface DoorItem {
  id: string;
  branchId: string;
  branchName: string;
  name: string;
  deviceId: string | null;
  deviceName: string | null;
  doorNo: number;
  areaId: string | null;
  areaName: string | null;
  antiPassback: "NONE" | "IN" | "OUT";
  accessTimezoneId: string | null;
  accessTimezoneName: string | null;
  isActive: boolean;
  plansCount: number;
}

/** Doors: which terminal and door number, the area, the passback side, and the door's own hours. */
@Injectable()
export class DoorsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly commands: DeviceCommandsService
  ) {}

  private get db() {
    return this.database.db;
  }

  list(user: UserResponseDto, q: DoorListQueryDto): Promise<DoorItem[]> {
    return this.db
      .select({
        id: doors.id,
        branchId: doors.branch_id,
        branchName: branches.name,
        name: doors.name,
        deviceId: doors.device_id,
        deviceName: devices.name,
        doorNo: doors.door_no,
        areaId: doors.area_id,
        areaName: areas.name,
        antiPassback: doors.anti_passback,
        accessTimezoneId: doors.access_timezone_id,
        accessTimezoneName: access_timezones.name,
        isActive: doors.is_active,
        plansCount: sql<number>`(select count(*)::int from ${subscription_plan_doors} pd where pd.door_id = ${doors}.id)`,
      })
      .from(doors)
      .innerJoin(branches, eq(branches.id, doors.branch_id))
      .leftJoin(devices, eq(devices.id, doors.device_id))
      .leftJoin(areas, eq(areas.id, doors.area_id))
      .leftJoin(access_timezones, eq(access_timezones.id, doors.access_timezone_id))
      .where(
        and(
          eq(doors.organization_id, orgOf(user)),
          branchWhere(scopeOf(user), doors.branch_id),
          q.branchId ? eq(doors.branch_id, q.branchId) : undefined,
          q.areaId ? eq(doors.area_id, q.areaId) : undefined
        )
      )
      .orderBy(asc(branches.name), asc(doors.name));
  }

  /** The terminal, area and hours of a door must be in the same company, and terminal and area in the door's branch. */
  private async checkLinks(org: string, dto: DoorDto, doorId: string | null) {
    const [branch] = await this.db.select({ id: branches.id }).from(branches).where(and(eq(branches.id, dto.branchId), eq(branches.organization_id, org)));
    if (!branch) throw new BadRequestException("Branch not found.");
    if (dto.deviceId) {
      const [d] = await this.db
        .select({ branchId: devices.branch_id })
        .from(devices)
        .where(and(eq(devices.id, dto.deviceId), eq(devices.organization_id, org), sql`${devices.removed_at} IS NULL`));
      if (!d) throw new BadRequestException("Device not found.");
      if (d.branchId !== dto.branchId) throw new BadRequestException("The device is in another branch.");
      const [clash] = await this.db
        .select({ name: doors.name })
        .from(doors)
        .where(and(eq(doors.device_id, dto.deviceId), eq(doors.door_no, dto.doorNo ?? 1), doorId ? sql`${doors.id} <> ${doorId}::uuid` : undefined));
      if (clash) throw new ConflictException(`Door ${dto.doorNo ?? 1} of this device is already "${clash.name}".`);
    }
    if (dto.areaId) {
      const [a] = await this.db.select({ branchId: areas.branch_id }).from(areas).where(and(eq(areas.id, dto.areaId), eq(areas.organization_id, org)));
      if (!a) throw new BadRequestException("Area not found.");
      if (a.branchId !== dto.branchId) throw new BadRequestException("The area is in another branch.");
    }
    if (dto.accessTimezoneId) {
      const [t] = await this.db
        .select({ id: access_timezones.id })
        .from(access_timezones)
        .where(and(eq(access_timezones.id, dto.accessTimezoneId), eq(access_timezones.organization_id, org)));
      if (!t) throw new BadRequestException("Access time zone not found.");
    }
  }

  async save(user: UserResponseDto, id: string | null, dto: DoorDto) {
    const org = orgOf(user);
    assertBranchesWritable(scopeOf(user), dto.branchId);
    await this.checkLinks(org, dto, id);
    const values = {
      branch_id: dto.branchId,
      name: dto.name,
      device_id: dto.deviceId || null,
      door_no: dto.doorNo ?? 1,
      area_id: dto.areaId || null,
      anti_passback: dto.antiPassback ?? "NONE",
      access_timezone_id: dto.accessTimezoneId || null,
      is_active: dto.isActive ?? true,
    };
    return uniqueName("A door named", dto.name, () =>
      this.db.transaction(async (tx) => {
        let savedId = id;
        if (id) {
          const [existing] = await tx.select({ branchId: doors.branch_id }).from(doors).where(and(eq(doors.id, id), eq(doors.organization_id, org)));
          if (!existing) throw new NotFoundException("Door not found.");
          assertBranchesWritable(scopeOf(user), existing.branchId);
          if (existing.branchId !== dto.branchId) throw new BadRequestException("A door stays in its branch. Add a new door for another branch.");
          await tx.update(doors).set({ ...values, updated_at: new Date() }).where(eq(doors.id, id));
        } else {
          const [row] = await tx.insert(doors).values({ organization_id: org, ...values }).returning({ id: doors.id });
          savedId = row.id;
        }
        await writeAudit(tx, auditLine(user, id ? "DOOR_UPDATED" : "DOOR_CREATED", "doors", savedId!, { name: dto.name }));
        return { id: savedId!, message: id ? `"${dto.name}" saved.` : `"${dto.name}" added.` };
      })
    );
  }

  /**
   * A plan with no door list opens every door of its branch, so removing the last door of a
   * plan's list would open more doors than before. A door that plans use is switched off instead.
   */
  async remove(user: UserResponseDto, id: string) {
    const org = orgOf(user);
    return this.db.transaction(async (tx) => {
      const [existing] = await tx.select({ branchId: doors.branch_id, name: doors.name }).from(doors).where(and(eq(doors.id, id), eq(doors.organization_id, org)));
      if (!existing) throw new NotFoundException("Door not found.");
      assertBranchesWritable(scopeOf(user), existing.branchId);
      const [used] = await tx.select({ n: sql<number>`count(*)::int` }).from(subscription_plan_doors).where(eq(subscription_plan_doors.door_id, id));
      if ((used?.n ?? 0) > 0) throw new ConflictException("Plans use this door, so it cannot be deleted. Switch it off instead.");
      await tx.delete(doors).where(eq(doors.id, id));
      await writeAudit(tx, auditLine(user, "DOOR_DELETED", "doors", id, { name: existing.name }));
      return { id, message: `"${existing.name}" deleted.` };
    });
  }

  /** Opens the door through its terminal. A terminal reached over TCP opens its own relay: the command carries no door number. */
  async open(user: UserResponseDto, id: string, dto: OpenDoorDto) {
    const [door] = await this.db
      .select({ name: doors.name, doorNo: doors.door_no, branchId: doors.branch_id, deviceId: doors.device_id, isActive: doors.is_active })
      .from(doors)
      .where(and(eq(doors.id, id), eq(doors.organization_id, orgOf(user))));
    if (!door) throw new NotFoundException("Door not found.");
    assertBranchesWritable(scopeOf(user), door.branchId);
    if (!door.isActive) throw new ConflictException("This door is switched off.");
    if (!door.deviceId) throw new ConflictException("This door has no terminal. Pick its device first.");
    const result = await this.commands.run(user, door.deviceId, { kind: "OPEN_DOOR", seconds: dto.seconds, doorNo: door.doorNo } as RunDeviceCommandDto);
    return { ...result, message: `${door.name}: ${result.message}` };
  }
}
