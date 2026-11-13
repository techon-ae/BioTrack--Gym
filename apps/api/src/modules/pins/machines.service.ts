import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { audit_logs, branches, device_users, devices, and, asc, eq, sql } from "@biometric/db";
import type { DeviceUserState, MachineSync, ResolvedScope } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertBranchesWritable, branchWhere } from "../../common/scope/scope-filter";
import { DeviceUsersService, PULL_LIMIT } from "../device-users/device-users.service";
import type { PinActor } from "./pins.service";

const STATES: DeviceUserState[] = ["PENDING", "SENT", "DONE", "FAILED", "UNSUPPORTED"];

const WAITING_FOR_ADMS =
  "Waiting for the machine to connect. Point its Cloud Server (ADMS) setting at this server to send it employees.";

/** Which machines receive employees, how far each one is, and the switches to change that. */
@Injectable()
export class MachinesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly deviceUsers: DeviceUsersService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async list(organizationId: string, scope: ResolvedScope): Promise<MachineSync[]> {
    const [machines, counts] = await Promise.all([
      this.db
        .select({
          deviceId: devices.id,
          name: devices.name,
          branchId: devices.branch_id,
          branchName: branches.name,
          connectionMode: devices.connection_mode,
          protocol: devices.protocol,
          syncUsers: devices.sync_users,
          lastSeenAt: devices.last_seen_at,
        })
        .from(devices)
        .leftJoin(branches, eq(devices.branch_id, branches.id))
        .where(and(eq(devices.organization_id, organizationId), eq(devices.is_active, true), branchWhere(scope, devices.branch_id)))
        .orderBy(asc(branches.name), asc(devices.name)),
      this.db
        .select({ deviceId: device_users.device_id, state: device_users.state, n: sql<number>`count(*)::int` })
        .from(device_users)
        .where(eq(device_users.organization_id, organizationId))
        .groupBy(device_users.device_id, device_users.state),
    ]);

    return machines.map((d) => {
      const byState = Object.fromEntries(STATES.map((s) => [s, 0])) as Record<DeviceUserState, number>;
      for (const c of counts) if (c.deviceId === d.deviceId) byState[c.state as DeviceUserState] = c.n;
      return {
        ...d,
        lastSeenAt: d.lastSeenAt?.toISOString() ?? null,
        counts: byState,
        limitation:
          d.connectionMode === "PULL" ? PULL_LIMIT : d.protocol === "ZKTECO_ADMS" ? null : WAITING_FOR_ADMS,
      };
    });
  }

  private async machineInReach(actor: PinActor, deviceId: string) {
    const [device] = await this.db
      .select({
        id: devices.id,
        name: devices.name,
        branchId: devices.branch_id,
        syncUsers: devices.sync_users,
        connectionMode: devices.connection_mode,
      })
      .from(devices)
      .where(
        and(eq(devices.organization_id, actor.organizationId), eq(devices.id, deviceId), branchWhere(actor.scope, devices.branch_id))
      );
    if (!device) throw new NotFoundException("Machine not found.");
    assertBranchesWritable(actor.scope, device.branchId);
    return device;
  }

  /**
   * Switch "send employees to this machine" on or off. On: everyone of the branch is queued
   * for it. Off: we stop managing its users and leave the machine as it is (nobody is deleted).
   */
  async setSync(actor: PinActor, deviceId: string, on: boolean) {
    const device = await this.machineInReach(actor, deviceId);
    if (on && device.connectionMode === "PULL") throw new BadRequestException(PULL_LIMIT);
    await this.db.transaction(async (tx) => {
      await tx.update(devices).set({ sync_users: on, updated_at: new Date() }).where(eq(devices.id, deviceId));
      if (on) await this.deviceUsers.planDevice(tx, actor.organizationId, deviceId);
      else await this.deviceUsers.forgetDevice(tx, actor.organizationId, deviceId);
      await tx.insert(audit_logs).values({
        organization_id: actor.organizationId,
        user_id: actor.userId,
        action: on ? "DEVICE_USER_SYNC_ON" : "DEVICE_USER_SYNC_OFF",
        entity: "devices",
        entity_id: deviceId,
        details: { name: device.name },
      });
    });
    return {
      message: on
        ? `Employees will be sent to ${device.name} the next time it connects.`
        : `${device.name} no longer receives employees. People already on it stay on it.`,
    };
  }

  /** Send everyone again, e.g. after the machine was reset or replaced. */
  async resend(actor: PinActor, deviceId: string) {
    const device = await this.machineInReach(actor, deviceId);
    if (!device.syncUsers) throw new BadRequestException("Switch on \"Send employees\" for this machine first.");
    await this.db.transaction((tx) => this.deviceUsers.resendDevice(tx, actor.organizationId, deviceId));
    return { message: `Everyone will be sent to ${device.name} again the next time it connects.` };
  }
}
