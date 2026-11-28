import { HttpException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { and, branches, departments, devices, employees, eq, inArray, organizations, runWithTenant, sql, errorText } from "@biometric/db";
import { readTimmyUsers, readZkUsers, removeZkUsers, syncZkClock, writeZkUsers, type ZkDeviceUser } from "@biometric/punch-core";
import { deviceName, endedPins, pinDeviceProblem, pinProblem } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { EmployeesService } from "../employees/employees.service";
import { DeviceSyncSignal } from "./device-sync-signal";

/** Department that employees found on a device are put in until HR moves them. */
export const UNASSIGNED_DEPARTMENT = "Unassigned";

/** After an employee change, wait this long for more changes before touching the terminals. */
const REQUEST_DELAY_MS = 2000;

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
  /** People found on the terminal with no employee become employees (the device's "import" switch). */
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
 * Keeps terminals that the server reads (PULL mode) and the employee list in step, both ways:
 *  - people on a terminal that have no employee yet become employees (department "Unassigned");
 *  - active employees of the terminal's branch that are not on it are added to it;
 *  - people whose employment has ended are taken off a ZKTeco terminal after their last working day.
 * Nobody else is removed from a terminal, and an employee record is never removed.
 *
 * It runs on a timer (DEVICE_USER_SYNC_SECONDS, default 60, 0 = timer off) and right after an
 * employee is added or changed. Running it twice, or from several API copies, is harmless:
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
    private readonly employeesService: EmployeesService,
    private readonly signal: DeviceSyncSignal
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
   * A deleted employee must also leave the terminals of their branch; otherwise the next sync
   * would find them there and make them an employee again. Best effort: a terminal that cannot be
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
        this.reportOnce(`device:${device.id}`, `Employee sync with ${device.ip}:${device.port} failed: ${errorText(err)}`);
      } finally {
        this.busy.delete(device.id);
      }
    }
  }

  private async syncDevice(device: SyncDevice) {
    // Timmy terminals: people are only READ into the software. Nothing is ever written to or deleted on the device.
    if (device.protocol === "TIMMY_HTTP") {
      const onTimmy = await readTimmyUsers({ ip: device.ip, port: device.port, password: device.password });
      this.reported.delete(`device:${device.id}`);
      await this.importMissingEmployees(device, onTimmy);
      return;
    }
    const target = { ip: device.ip, port: device.port };
    await this.keepClockRight(device);
    const onDevice = await readZkUsers(target);
    this.reported.delete(`device:${device.id}`);

    await this.importMissingEmployees(device, onDevice);
    await this.removeLeavers(device, onDevice);

    const wanted = await this.employeesFor(device, new Set(onDevice.map((u) => u.pin)));
    if (wanted.length === 0) return;
    const result = await writeZkUsers(target, wanted);
    if (result.added.length > 0) this.log.log(`Added ${result.added.length} employee(s) to ${device.ip}: ${result.added.join(", ")}`);
    if (result.updated.length > 0) this.log.log(`Updated ${result.updated.length} employee(s) on ${device.ip}: ${result.updated.join(", ")}`);
    for (const f of result.failed) this.reportOnce(`write:${device.id}:${f.pin}`, `Could not add User ID ${f.pin} to ${device.ip}: ${f.reason}`);
  }

  /**
   * User IDs of people whose last working day is over (and that nobody else holds). A terminal of
   * any branch must drop them: the person may have been transferred or enrolled there by hand.
   */
  async leaverPins(organizationId: string): Promise<Set<string>> {
    const rows = await this.db
      .select({ pin: employees.device_pin, status: employees.status, endDate: employees.end_date, timeZone: branches.timezone })
      .from(employees)
      .innerJoin(branches, eq(employees.branch_id, branches.id))
      .where(
        and(
          eq(employees.organization_id, organizationId),
          // Only IDs a leaver held, with everyone else who holds the same ID now.
          sql`${employees.device_pin} IN (SELECT device_pin FROM employees WHERE organization_id = ${organizationId}::uuid AND status = 'TERMINATED')`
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

  /** Every PIN that already belongs to an employee of the company, leavers included. */
  private async knownPins(organizationId: string): Promise<Set<string>> {
    const rows = await this.db.select({ pin: employees.device_pin }).from(employees).where(eq(employees.organization_id, organizationId));
    return new Set(rows.map((r) => r.pin));
  }

  private async unassignedDepartment(organizationId: string, branchId: string): Promise<string> {
    await this.db
      .insert(departments)
      .values({ organization_id: organizationId, branch_id: branchId, name: UNASSIGNED_DEPARTMENT })
      .onConflictDoNothing();
    const [row] = await this.db
      .select({ id: departments.id })
      .from(departments)
      .where(and(eq(departments.organization_id, organizationId), eq(departments.branch_id, branchId), eq(departments.name, UNASSIGNED_DEPARTMENT)));
    return row.id;
  }

  /** Terminal -> software: each person on the terminal that nobody owns becomes an employee. */
  async importUsers(device: Pick<SyncDevice, "organizationId" | "branchId" | "ip" | "importUsers">, users: ZkDeviceUser[]) {
    await this.importMissingEmployees(device, users);
  }

  private async importMissingEmployees(
    device: Pick<SyncDevice, "organizationId" | "branchId" | "ip" | "importUsers">,
    onDevice: ZkDeviceUser[]
  ) {
    // Switched off for this terminal: its unknown people stay off the employee list (punches are kept, unmatched).
    if (!device.importUsers) return;
    const known = await this.knownPins(device.organizationId);
    const fresh = onDevice.filter((u) => !known.has(u.pin) && pinProblem(u.pin) === null);
    if (fresh.length === 0) return;

    const departmentId = await this.unassignedDepartment(device.organizationId, device.branchId);
    for (const user of fresh) {
      try {
        await this.employeesService.createEmployee(device.organizationId, {
          ...splitDeviceName(user.name, user.pin),
          employeeCode: user.pin,
          devicePin: user.pin,
          cardNo: user.cardNumber ? String(user.cardNumber) : undefined,
          devicePrivilege: user.isDeviceAdmin ? "ADMIN" : "USER",
          branchId: device.branchId,
          departmentId,
        });
        this.log.log(`Imported User ID ${user.pin} (${user.name || "no name"}) from ${device.ip} as an employee`);
      } catch (err) {
        // Plan limit, duplicate code and similar: per person, so report and go on.
        if (!(err instanceof HttpException)) throw err;
        this.reportOnce(`import:${device.organizationId}:${user.pin}`, `Could not import User ID ${user.pin} from ${device.ip}: ${errorText(err)}`);
      }
    }
  }

  /** Software -> terminal: every active employee of the terminal's branch. New ones are added, existing ones brought up to date. */
  private async employeesFor(device: SyncDevice, devicePins: Set<string>) {
    const rows = await this.db
      .select({
        pin: employees.device_pin,
        first: employees.first_name,
        last: employees.last_name,
        cardNo: employees.card_no,
        privilege: employees.device_privilege,
      })
      .from(employees)
      .where(
        and(
          eq(employees.organization_id, device.organizationId),
          eq(employees.branch_id, device.branchId),
          eq(employees.status, "ACTIVE")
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
    return all
      .filter((r) => pinDeviceProblem(r.pin, device.protocol) === null)
      .map((r) => ({
        pin: r.pin,
        // A person made from a nameless device user keeps that blank on the terminal.
        name: displayName(r.first, r.last) === `Device user ${r.pin}` ? "" : displayName(r.first, r.last),
        cardNumber: r.cardNo ? Number(r.cardNo) : null,
        isAdmin: r.privilege === "ADMIN",
      }));
  }
}
