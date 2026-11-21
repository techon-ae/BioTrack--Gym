import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { createHash } from "crypto";
import { findDeviceBySerial, storePunches } from "@biometric/punch-core";
import type { DeviceContext, IngestResult } from "@biometric/punch-core";
import { DatabaseService } from "../../database/database.service";
import { PushPunchesDto } from "./dto/push-punches.dto";
import { PunchEventsService } from "./punch-events.service";

// Compared when the serial is unknown, so a wrong serial and a wrong secret take equal time.
const DUMMY_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8.GtUeQY6mbq4uYvGQmZ4mQvO5y1eC";

/** A successful secret check is remembered briefly: bcrypt is deliberately slow and devices push often. */
const VERIFIED_TTL_MS = 5 * 60 * 1000;
const VERIFIED_MAX = 5000;

/**
 * Push path: authenticates a device by serial + secret, then hands the punches to the shared
 * `storePunches` (packages/punch-core), the same code the pull worker uses.
 */
@Injectable()
export class PunchIngestService {
  /** key = hash of (device, stored secret hash, presented secret); a rotated secret changes the key. */
  private readonly verified = new Map<string, number>();

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly punchEvents: PunchEventsService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** Narrow, unscoped lookup: a device has no login, so only its serial identifies the company. */
  private async authenticate(serialNumber: string, secret: string): Promise<DeviceContext> {
    const row = await findDeviceBySerial(this.db, serialNumber);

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
      syncFromDevice: row.syncFromDevice,
    };
  }

  async ingest(dto: PushPunchesDto): Promise<IngestResult> {
    const device = await this.authenticate(dto.serialNumber, dto.secret);
    const result = await storePunches(this.db, device, dto.punches, "DEVICE_PUSH");
    if (result.rejected.length === result.received) {
      throw new BadRequestException("No punch in the request had a valid time.");
    }
    if (result.saved > 0) this.punchEvents.punchesSaved(device.organizationId);
    return result;
  }
}
