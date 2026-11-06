import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { createHash } from "crypto";
import {
  attendance_recalc_queue,
  branches,
  devices,
  employees,
  organizations,
  punches,
  runWithTenant,
  eq,
  and,
  inArray,
} from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { DevicePunchDto, PushPunchesDto } from "./dto/push-punches.dto";
import { localToUtc } from "./utils/local-time";

// Compared when the serial is unknown, so a wrong serial and a wrong secret take equal time.
const DUMMY_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8.GtUeQY6mbq4uYvGQmZ4mQvO5y1eC";

export interface IngestResult {
  received: number;
  saved: number;
  duplicates: number;
  unmatched: number;
  rejected: { index: number; reason: string }[];
}

/** Who a batch of punches belongs to, resolved from the device (never from the payload). */
export interface DeviceContext {
  deviceId: string;
  organizationId: string;
  timezone: string;
  orgStatus: string;
  isActive: boolean;
}

/** A successful secret check is remembered briefly: bcrypt is deliberately slow and devices push often. */
const VERIFIED_TTL_MS = 5 * 60 * 1000;
const VERIFIED_MAX = 5000;

export type PunchSource = "DEVICE_PUSH" | "DEVICE_PULL";

/**
 * The shared brain of punch collection. Every way a punch can arrive (push endpoint,
 * pull worker, future brand drivers) ends in `store()` with the standard punch shape.
 */
@Injectable()
export class PunchIngestService {
  /** key = hash of (device, stored secret hash, presented secret); a rotated secret changes the key. */
  private readonly verified = new Map<string, number>();

  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  private contextQuery() {
    return this.db
      .select({
        deviceId: devices.id,
        organizationId: devices.organization_id,
        secretHash: devices.secret_hash,
        isActive: devices.is_active,
        timezone: branches.timezone,
        orgStatus: organizations.status,
      })
      .from(devices)
      .innerJoin(branches, eq(devices.branch_id, branches.id))
      .innerJoin(organizations, eq(devices.organization_id, organizations.id));
  }

  /** Narrow, unscoped lookup: a device has no login, so only its serial identifies the company. */
  private async authenticate(serialNumber: string, secret: string): Promise<DeviceContext> {
    const [row] = await this.contextQuery().where(eq(devices.serial_number, serialNumber)).limit(1);

    if (!row || !row.secretHash) {
      await bcrypt.compare(secret, DUMMY_HASH);
      throw new UnauthorizedException("Invalid device credentials.");
    }
    const key = createHash("sha256").update(`${row.deviceId}:${row.secretHash}:${secret}`).digest("hex");
    const cachedUntil = this.verified.get(key);
    if (!cachedUntil || cachedUntil < Date.now()) {
      if (!(await bcrypt.compare(secret, row.secretHash))) {
        throw new UnauthorizedException("Invalid device credentials.");
      }
      if (this.verified.size >= VERIFIED_MAX) this.verified.clear();
      this.verified.set(key, Date.now() + VERIFIED_TTL_MS);
    }
    return this.assertAccepting(row);
  }

  /** Context of a device the server itself is pulling from (no secret involved). */
  async loadDeviceContext(deviceId: string): Promise<DeviceContext | null> {
    const [row] = await this.contextQuery().where(eq(devices.id, deviceId)).limit(1);
    return row ?? null;
  }

  private assertAccepting(row: DeviceContext): DeviceContext {
    if (row.orgStatus === "CANCELLED") {
      throw new ForbiddenException("This company account is cancelled.");
    }
    if (!row.isActive) {
      throw new ForbiddenException("This device is deactivated.");
    }
    return {
      deviceId: row.deviceId,
      organizationId: row.organizationId,
      timezone: row.timezone,
      orgStatus: row.orgStatus,
      isActive: row.isActive,
    };
  }

  /** Push path: authenticate by serial + secret, then store. */
  async ingest(dto: PushPunchesDto): Promise<IngestResult> {
    const device = await this.authenticate(dto.serialNumber, dto.secret);
    const result = await this.store(device, dto.punches, "DEVICE_PUSH");
    if (result.rejected.length === result.received) {
      throw new BadRequestException("No punch in the request had a valid time.");
    }
    return result;
  }

  /** Saves punches for an already-identified device. Used by push and by the pull worker. */
  async store(device: DeviceContext, input: DevicePunchDto[], source: PunchSource): Promise<IngestResult> {
    // Every query below is confined to the device's company by row-level security.
    return runWithTenant(device.organizationId, async () => {
      const rejected: IngestResult["rejected"] = [];
      const parsed: {
        pin: string;
        at: Date;
        workDate: string;
        raw: unknown;
        state: string;
        verify: string | null;
      }[] = [];

      input.forEach((p, index) => {
        const when = localToUtc(p.time, device.timezone);
        if (!when) {
          rejected.push({ index, reason: "Invalid time" });
          return;
        }
        parsed.push({
          pin: p.pin,
          at: when.at,
          workDate: when.workDate,
          raw: p,
          state: p.state ?? "UNKNOWN",
          verify: p.verifyMode ?? null,
        });
      });

      let saved = 0;
      let unmatched = 0;

      if (parsed.length > 0) {
        const pins = [...new Set(parsed.map((p) => p.pin))];
        const matches = await this.db
          .select({ id: employees.id, pin: employees.device_pin })
          .from(employees)
          .where(and(eq(employees.organization_id, device.organizationId), inArray(employees.device_pin, pins)));
        const employeeByPin = new Map(matches.map((m) => [m.pin, m.id]));

        const inserted = await this.db
          .insert(punches)
          .values(
            parsed.map((p) => ({
              organization_id: device.organizationId,
              device_id: device.deviceId,
              employee_id: employeeByPin.get(p.pin) ?? null,
              device_pin: p.pin,
              punched_at: p.at,
              punch_state: p.state as "UNKNOWN",
              verify_mode: p.verify as "OTHER" | null,
              source,
              raw_payload: p.raw,
            })),
          )
          // Same device + PIN + second already stored: skip silently (safe resend / overlapping pull).
          .onConflictDoNothing()
          .returning({ pin: punches.device_pin, at: punches.punched_at, employeeId: punches.employee_id });

        saved = inserted.length;
        unmatched = inserted.filter((r) => !r.employeeId).length;

        // Queue each affected employee-day for recalculation.
        const dateByKey = new Map(parsed.map((p) => [`${p.pin}|${p.at.getTime()}`, p.workDate]));
        const days = new Map<string, { employee_id: string; work_date: string }>();
        for (const r of inserted) {
          if (!r.employeeId || !r.pin) continue;
          const workDate = dateByKey.get(`${r.pin}|${r.at.getTime()}`);
          if (workDate) days.set(`${r.employeeId}|${workDate}`, { employee_id: r.employeeId, work_date: workDate });
        }
        if (days.size > 0) {
          await this.db
            .insert(attendance_recalc_queue)
            .values([...days.values()].map((d) => ({ organization_id: device.organizationId, ...d })))
            .onConflictDoNothing();
        }
      }

      await this.db.update(devices).set({ last_seen_at: new Date() }).where(eq(devices.id, device.deviceId));

      return {
        received: input.length,
        saved,
        duplicates: parsed.length - saved,
        unmatched,
        rejected,
      };
    });
  }
}
