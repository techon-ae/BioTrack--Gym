import { HttpException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { and, branches, departments, devices, members, eq, inArray, organizations, runWithTenant, sql, errorText } from "@biometric/db";
import { readTimmyUsers, readZkUsers, removeZkUsers, syncZkClock, writeZkUsers, type ZkDeviceUser } from "@biometric/punch-core";
import { deviceName, endedPins, pinDeviceProblem, pinProblem } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { MembersService } from "../members/members.service";
import { AccessRulesService } from "../access-rules/access-rules.service";
import { DeviceUsersService } from "../device-users/device-users.service";
import { UNASSIGNED_DEPARTMENT, defaultDepartmentId } from "../../common/utils/default-department";
import { DeviceSyncSignal } from "./device-sync-signal";

/** Department that members found on a device are put in until HR moves them. */
export { UNASSIGNED_DEPARTMENT };

/** After a member change, wait this long for more changes before touching the terminals. */
const REQUEST_DELAY_MS = 2000;

/** What one sync of a terminal changed. */
export interface DeviceSyncSummary {
  added: number;
  updated: number;
  failed: number;
  note?: string;
}

export interface SyncDevice {
  id: string;
  organizationId: string;
  branchId: string;
  ip: string;
  port: number;
  protocol: string;
  /** Web admin password of the device (Timmy terminals). */
  password: string | null;
  /** Time zone of the terminal's branch, used to keep its clock right. */
  timezone: string;
  /** People found on the terminal with no member become members (the device's "import" switch). */
  importUsers: boolean;
}

/** "Jane" + "Mary Doe" -> "Jane Mary Doe", as the terminal will show it. */
const displayName = (first: string, last: string | null) => deviceName([first, last].filter(Boolean).join(" "));

/** "Jane Mary Doe" -> first "Jane", last "Mary Doe"; an empty name falls back to the PIN. */
export function splitDeviceName(name: string, pin: string): { firstName: string; lastName?: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: `Device user ${pin}` };
  const [firstName, ...rest] = parts;
  return rest.length > 0 ? { firstName, lastName: rest.join(" ") } : { firstName };
}

/**
 * Keeps terminals that the server reads (PULL mode) and the member list in step, both ways:
 *  - people on a terminal that have no member yet become members (department "Unassigned");
 *  - active members of the terminal's branch that are not on it are added to it;
 *  - people whose employment has ended are taken off a ZKTeco terminal after their last working day.
 * Nobody else is removed from a terminal, and a member record is never removed.
 *
 * It runs on a timer (DEVICE_USER_SYNC_SECONDS, default 60, 0 = timer off) and right after an
 * member is added or changed. Running it twice, or from several API copies, is harmless:
 * adding a person that already exists is skipped.
 */
@Injectable()
export class DeviceSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(DeviceSyncService.name);
  private timer: NodeJS.Timeout | null = null;
  private readonly busy = new Set<string>();
  private readonly pending = new Map<string, NodeJS.Timeout>();
  /** Problems already logged, so a person who cannot be imported is not reported every minute. */
  private readonly reported = new Set<string>();

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly membersService: MembersService,
    private readonly signal: DeviceSyncSignal,
    private readonly accessRules: AccessRulesService,
    private readonly deviceUsers: DeviceUsersService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  onModuleInit() {
    this.signal.onRequest((organizationId) => this.requestOrganization(organizationId));
    this.signal.onRemoval((organizationId, branchId, pin) => void this.removeFromDevices(organizationId, branchId, pin));
    const seconds = Number(process.env.DEVICE_USER_SYNC_SECONDS ?? 60);
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    setTimeout(() => void this.syncAll(), 20_000).unref();
    this.timer = setInterval(() => void this.syncAll(), seconds * 1000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    for (const handle of this.pending.values()) clearTimeout(handle);
  }

  /**
   * A deleted member must also leave the terminals of their branch; otherwise the next sync
   * would find them there and make them a member again. Best effort: a terminal that cannot be
   * reached is logged, and the person can be removed on its screen.
   */
  private async removeFromDevices(organizationId: string, branchId: string, pin: string) {
    try {
      const list = (await this.pullDevices(organizationId)).filter((d) => d.branchId === branchId && d.protocol === "ZKTECO_PULL");
      for (const device of list) {
        try {
          const result = await removeZkUsers({ ip: device.ip, port: device.port }, [pin]);
          if (result.removed.length > 0) this.log.log(`Removed User ID ${pin} from ${device.ip}`);
        } catch (err) {
          this.log.warn(`Could not remove User ID ${pin} from ${device.ip}: ${errorText(err)}. Remove it on the terminal.`);
        }
      }
    } catch (err) {
      this.log.warn(`Could not remove User ID ${pin} from the terminals: ${errorText(err)}`);
    }
  }

  private requestOrganization(organizationId: string) {
    clearTimeout(this.pending.get(organizationId));
    const handle = setTimeout(() => {
      this.pending.delete(organizationId);
      void this.syncAll(organizationId);
    }, REQUEST_DELAY_MS);
    handle.unref();
    this.pending.set(organizationId, handle);
  }

  /** PULL terminals the server connects to (of one company when given). */
  pullDevices(organizationId?: string): Promise<SyncDevice[]> {
    return this.db
      .select({
        id: devices.id,
        organizationId: devices.organization_id,
        branchId: devices.branch_id,
        ip: sql<string>`${devices.ip_address}`,
        port: devices.port,
        protocol: devices.protocol,
        password: devices.device_password,
        timezone: branches.timezone,
        importUsers: devices.import_users,
      })
      .from(devices)
      .innerJoin(organizations, eq(devices.organization_id, organizations.id))
      .innerJoin(branches, eq(devices.branch_id, branches.id))
      .where(
        and(
          eq(devices.connection_mode, "PULL"),
          inArray(devices.protocol, ["ZKTECO_PULL", "TIMMY_HTTP"]),
          eq(devices.is_active, true),
          sql`${devices.ip_address} IS NOT NULL`,
          inArray(organizations.status, ["TRIAL", "ACTIVE"]),
          organizationId ? eq(devices.organization_id, organizationId) : undefined
        )
      );
  }

  /** Syncs every PULL terminal (of one company when given). One failing terminal never stops the rest. */
  async syncAll(organizationId?: string) {
    await this.gatePushTerminals(organizationId);
    let list: SyncDevice[];
    try {
      list = await this.pullDevices(organizationId);
    } catch (err) {
      this.log.warn(`Could not list devices to sync: ${errorText(err)}`);
      return;
    }
    for (const device of list) {
      if (this.busy.has(device.id)) continue;
      this.busy.add(device.id);
      try {
        await runWithTenant(device.organizationId, () => this.syncDevice(device));
      } catch (err) {
        this.reportOnce(`device:${device.id}`, `Member sync with ${device.ip}:${device.port} failed: ${errorText(err)}`);
      } finally {
        this.busy.delete(device.id);
      }
    }
  }

  /**
   * Door access follows the plan on push (ADMS) terminals. They cannot switch a person off, so a member
   * with no right to enter is taken off the terminal (their fingerprints there go with them) and put back
   * when the right returns. Terminal admins stay. With the rule off, everyone held back is put back.
   */
  async gatePushTerminals(organizationId?: string) {
    let terminals: { id: string; organizationId: string; branchId: string; timezone: string }[];
    try {
      terminals = await this.db
        .select({ id: devices.id, organizationId: devices.organization_id, branchId: devices.branch_id, timezone: branches.timezone })
        .from(devices)
        .innerJoin(organizations, eq(devices.organization_id, organizations.id))
        .innerJoin(branches, eq(devices.branch_id, branches.id))
        .where(
          and(
            eq(devices.protocol, "ZKTECO_ADMS"),
            eq(devices.is_active, true),
            eq(devices.sync_users, true),
            sql`${devices.removed_at} IS NULL`,
            inArray(organizations.status, ["TRIAL", "ACTIVE"]),
            organizationId ? eq(devices.organization_id, organizationId) : undefined
          )
        );
    } catch (err) {
      this.log.warn(`Could not list push terminals for door access: ${errorText(err)}`);
      return;
    }
    for (const t of terminals) {
      try {
        await runWithTenant(t.organizationId, () => this.gatePushTerminal(t));
      } catch (err) {
        this.reportOnce(`gate:${t.id}`, `Door access on push terminal ${t.id} failed: ${errorText(err)}`);
      }
    }
  }

  private async gatePushTerminal(t: { id: string; organizationId: string; branchId: string; timezone: string }) {
    const access = await this.accessRules.forTerminal(t);
    const held = await this.db.execute<{ member_id: string }>(
      sql`SELECT member_id FROM device_users WHERE device_id = ${t.id}::uuid AND access_blocked`
    );
    const heldIds = new Set(held.rows.map((r) => r.member_id));
    let blocked = new Set<string>();
    if (access.decide) {
      const rows = await this.db
        .select({ id: members.id, privilege: members.device_privilege })
        .from(members)
        .where(and(eq(members.organization_id, t.organizationId), eq(members.branch_id, t.branchId), eq(members.status, "ACTIVE")));
      blocked = new Set(rows.filter((r) => r.privilege !== "ADMIN" && !access.decide!(r.id).allowed).map((r) => r.id));
    }
    const toBlock = [...blocked].filter((id) => !heldIds.has(id));
    const toUnblock = [...heldIds].filter((id) => !blocked.has(id));
    if (toBlock.length === 0 && toUnblock.length === 0) return;
    const uuids = (ids: string[]) => sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);
    await this.db.transaction(async (tx) => {
      if (toBlock.length > 0) {
        // A person who was never on the terminal still gets a row, or the next member change would add them.
        await tx.execute(sql`
          INSERT INTO device_users (organization_id, device_id, member_id, pin, name, wanted, state, access_blocked, done_at)
          SELECT e.organization_id, ${t.id}::uuid, e.id, e.device_pin, left(concat_ws(' ', e.first_name, e.last_name), 100), 'ABSENT', 'DONE', true, now()
          FROM members e WHERE e.id IN (${uuids(toBlock)})
          ON CONFLICT (device_id, member_id) DO UPDATE SET access_blocked = true, updated_at = now()`);
        await this.deviceUsers.planMembers(tx, t.organizationId, toBlock);
        this.log.log(`Door access: ${toBlock.length} member(s) taken off push terminal ${t.id} (no right to enter now)`);
      }
      if (toUnblock.length > 0) {
        await tx.execute(sql`UPDATE device_users SET access_blocked = false, updated_at = now() WHERE device_id = ${t.id}::uuid AND member_id IN (${uuids(toUnblock)})`);
        await this.deviceUsers.planMembers(tx, t.organizationId, toUnblock);
        this.log.log(`Door access: ${toUnblock.length} member(s) put back on push terminal ${t.id}`);
      }
    });
  }

  /**
   * Door access follows the plan on a Timmy terminal. It can switch a person off without deleting them
   * (`enableuser`), so fingerprints and faces stay. Returns the members to switch off (everyone with no
   * right to enter now) and those switched off earlier who may enter again. Terminal admins are never switched off.
   */
  async timmyAccessPlan(t: { id: string; organizationId: string; branchId: string; timezone: string }) {
    const access = await this.accessRules.forTerminal(t);
    const held = await this.db.execute<{ member_id: string }>(
      sql`SELECT member_id FROM device_users WHERE device_id = ${t.id}::uuid AND access_blocked`
    );
    const heldIds = new Set(held.rows.map((r) => r.member_id));
    const rows = await this.db
      .select({ id: members.id, pin: members.device_pin, privilege: members.device_privilege, status: members.status })
      .from(members)
      .where(and(eq(members.organization_id, t.organizationId), eq(members.branch_id, t.branchId)));
    const block = access.decide
      ? rows.filter((r) => r.status === "ACTIVE" && r.privilege !== "ADMIN" && !access.decide!(r.id).allowed)
      : [];
    const blockIds = new Set(block.map((r) => r.id));
    const unblock = rows.filter((r) => heldIds.has(r.id) && !blockIds.has(r.id));
    return { followsPlan: Boolean(access.decide), block: block.map((r) => ({ id: r.id, pin: r.pin })), unblock: unblock.map((r) => ({ id: r.id, pin: r.pin })) };
  }

  /** Remembers who the terminal was told to switch off (and on again), so a later pass switches the right people on. */
  async timmyAccessRecord(t: { id: string; organizationId: string }, blockedIds: string[], unblockedIds: string[]) {
    const uuids = (ids: string[]) => sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);
    if (blockedIds.length > 0) {
      await this.db.execute(sql`
        INSERT INTO device_users (organization_id, device_id, member_id, pin, name, wanted, state, access_blocked, done_at)
        SELECT e.organization_id, ${t.id}::uuid, e.id, e.device_pin, left(concat_ws(' ', e.first_name, e.last_name), 100), 'PRESENT', 'DONE', true, now()
        FROM members e WHERE e.id IN (${uuids(blockedIds)}) AND e.organization_id = ${t.organizationId}::uuid
        ON CONFLICT (device_id, member_id) DO UPDATE SET access_blocked = true, updated_at = now()`);
    }
    if (unblockedIds.length > 0) {
      await this.db.execute(sql`UPDATE device_users SET access_blocked = false, updated_at = now() WHERE device_id = ${t.id}::uuid AND member_id IN (${uuids(unblockedIds)})`);
    }
  }

  /** Syncs one PULL terminal now and says what changed; null when it is not one the server reads. */
  async syncNow(organizationId: string, deviceId: string): Promise<DeviceSyncSummary | null> {
    const device = (await this.pullDevices(organizationId)).find((d) => d.id === deviceId);
    if (!device) return null;
    if (this.busy.has(device.id)) return { added: 0, updated: 0, failed: 0, note: "A sync of this terminal is already running." };
    this.busy.add(device.id);
    try {
      return await runWithTenant(device.organizationId, () => this.syncDevice(device));
    } finally {
      this.busy.delete(device.id);
    }
  }

  private async syncDevice(device: SyncDevice): Promise<DeviceSyncSummary> {
    // Timmy terminals: people are only READ into the software. Nothing is ever written to or deleted on the device.
    if (device.protocol === "TIMMY_HTTP") {
      const onTimmy = await readTimmyUsers({ ip: device.ip, port: device.port, password: device.password });
      this.reported.delete(`device:${device.id}`);
      await this.importMissingMembers(device, onTimmy);
      return { added: 0, updated: 0, failed: 0, note: "This terminal type is only read." };
    }
    const target = { ip: device.ip, port: device.port };
    await this.keepClockRight(device);
    const onDevice = await readZkUsers(target);
    this.reported.delete(`device:${device.id}`);

    await this.importMissingMembers(device, onDevice);
    await this.removeLeavers(device, onDevice);

    const wanted = await this.membersFor(device, new Set(onDevice.map((u) => u.pin)));
    if (wanted.length === 0) return { added: 0, updated: 0, failed: 0 };
    const result = await writeZkUsers(target, wanted);
    if (result.added.length > 0) this.log.log(`Added ${result.added.length} member(s) to ${device.ip}: ${result.added.join(", ")}`);
    if (result.updated.length > 0) this.log.log(`Updated ${result.updated.length} member(s) on ${device.ip}: ${result.updated.join(", ")}`);
    for (const f of result.failed) this.reportOnce(`write:${device.id}:${f.pin}`, `Could not add User ID ${f.pin} to ${device.ip}: ${f.reason}`);
    return { added: result.added.length, updated: result.updated.length, failed: result.failed.length };
  }

  /**
   * User IDs of people whose last working day is over (and that nobody else holds). A terminal of
   * any branch must drop them: the person may have been transferred or enrolled there by hand.
   */
  async leaverPins(organizationId: string): Promise<Set<string>> {
    const rows = await this.db
      .select({ pin: members.device_pin, status: members.status, endDate: members.end_date, timeZone: branches.timezone })
      .from(members)
      .innerJoin(branches, eq(members.branch_id, branches.id))
      .where(
        and(
          eq(members.organization_id, organizationId),
          // Only IDs a leaver held, with everyone else who holds the same ID now.
          sql`${members.device_pin} IN (SELECT device_pin FROM members WHERE organization_id = ${organizationId}::uuid AND status = 'TERMINATED')`
        )
      );
    return endedPins(rows);
  }

  /** Takes people who have left off a ZKTeco terminal, with their fingerprints and faces. Punches stay in the app. */
  private async removeLeavers(device: SyncDevice, onDevice: ZkDeviceUser[]) {
    const leavers = await this.leaverPins(device.organizationId);
    const pins = onDevice.map((u) => u.pin).filter((pin) => leavers.has(pin));
    if (pins.length === 0) return;
    try {
      const result = await removeZkUsers({ ip: device.ip, port: device.port }, pins);
      if (result.removed.length > 0) this.log.warn(`Removed from ${device.ip} because employment ended: ${result.removed.join(", ")}`);
      this.reported.delete(`leaver:${device.id}`);
    } catch (err) {
      // The next sync tries again; adding the others must not wait for it.
      this.reportOnce(`leaver:${device.id}`, `Could not remove people who have left from ${device.ip}: ${errorText(err)}`);
    }
  }

  /** A terminal that lost power falls back to the year 2000; every punch would then get a useless date. */
  private async keepClockRight(device: SyncDevice) {
    try {
      const clock = await syncZkClock({ ip: device.ip, port: device.port }, device.timezone);
      if (clock.changed) this.log.warn(`Terminal ${device.ip} clock was ${clock.before}; set to ${device.timezone} time`);
    } catch (err) {
      this.reportOnce(`clock:${device.id}`, `Could not check the clock of ${device.ip}: ${errorText(err)}`);
    }
  }

  private reportOnce(key: string, message: string) {
    if (this.reported.has(key)) return;
    this.reported.add(key);
    this.log.warn(message);
  }

  /** Every PIN that already belongs to a member of the company, leavers included. */
  private async knownPins(organizationId: string): Promise<Set<string>> {
    const rows = await this.db.select({ pin: members.device_pin }).from(members).where(eq(members.organization_id, organizationId));
    return new Set(rows.map((r) => r.pin));
  }

  private unassignedDepartment(organizationId: string, branchId: string): Promise<string> {
    return defaultDepartmentId(this.db, organizationId, branchId);
  }

  /** Terminal -> software: each person on the terminal that nobody owns becomes a member. */
  async importUsers(device: Pick<SyncDevice, "organizationId" | "branchId" | "ip" | "importUsers">, users: ZkDeviceUser[]) {
    await this.importMissingMembers(device, users);
  }

  private async importMissingMembers(
    device: Pick<SyncDevice, "organizationId" | "branchId" | "ip" | "importUsers">,
    onDevice: ZkDeviceUser[]
  ) {
    // Switched off for this terminal: its unknown people stay off the member list (punches are kept, unmatched).
    if (!device.importUsers) return;
    const known = await this.knownPins(device.organizationId);
    const fresh = onDevice.filter((u) => !known.has(u.pin) && pinProblem(u.pin) === null);
    if (fresh.length === 0) return;

    const departmentId = await this.unassignedDepartment(device.organizationId, device.branchId);
    for (const user of fresh) {
      try {
        await this.membersService.createMember(device.organizationId, {
          ...splitDeviceName(user.name, user.pin),
          memberCode: user.pin,
          devicePin: user.pin,
          cardNo: user.cardNumber ? String(user.cardNumber) : undefined,
          devicePrivilege: user.isDeviceAdmin ? "ADMIN" : "USER",
          branchId: device.branchId,
          departmentId,
        });
        this.log.log(`Imported User ID ${user.pin} (${user.name || "no name"}) from ${device.ip} as a member`);
      } catch (err) {
        // Plan limit, duplicate code and similar: per person, so report and go on.
        if (!(err instanceof HttpException)) throw err;
        this.reportOnce(`import:${device.organizationId}:${user.pin}`, `Could not import User ID ${user.pin} from ${device.ip}: ${errorText(err)}`);
      }
    }
  }

  /** Software -> terminal: every active member of the terminal's branch. New ones are added, existing ones brought up to date. */
  private async membersFor(device: SyncDevice, devicePins: Set<string>) {
    const rows = await this.db
      .select({
        id: members.id,
        pin: members.device_pin,
        first: members.first_name,
        last: members.last_name,
        cardNo: members.card_no,
        privilege: members.device_privilege,
      })
      .from(members)
      .where(
        and(
          eq(members.organization_id, device.organizationId),
          eq(members.branch_id, device.branchId),
          eq(members.status, "ACTIVE")
        )
      );
    const absent = rows.filter((r) => !devicePins.has(r.pin));
    const all = rows;
    for (const r of absent) {
      const problem = pinDeviceProblem(r.pin, device.protocol);
      if (problem) {
        this.reportOnce(
          `pin:${device.id}:${r.pin}`,
          `${displayName(r.first, r.last)} (User ID "${r.pin}") cannot be put on ${device.ip}: ${problem}`
        );
      }
    }
    // Door access follows the plan (when the company has it on): people without an active, paid-up
    // plan for this terminal's doors are switched off on it (never deleted); the rest get their hours.
    const access = await this.accessRules.forTerminal({
      id: device.id,
      organizationId: device.organizationId,
      branchId: device.branchId,
      timezone: device.timezone,
    });
    return all
      .filter((r) => pinDeviceProblem(r.pin, device.protocol) === null)
      .map((r) => {
        const isAdmin = r.privilege === "ADMIN";
        const decision = access.decide && !isAdmin ? access.decide(r.id) : null;
        return {
          pin: r.pin,
          // A person made from a nameless device user keeps that blank on the terminal.
          name: displayName(r.first, r.last) === `Device user ${r.pin}` ? "" : displayName(r.first, r.last),
          cardNumber: r.cardNo ? Number(r.cardNo) : null,
          isAdmin,
          // Terminal admins are never switched off. With the rule off, anyone switched off earlier is switched on again.
          ...(access.decide
            ? { access: decision ? { disabled: !decision.allowed, timezoneSlots: decision.timezoneSlots } : { disabled: false, timezoneSlots: [] } }
            : { restoreAccess: true }),
        };
      });
  }
}
