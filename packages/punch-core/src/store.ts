import {
  enqueueRecalcDays,
  punchRecalcDates,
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
import type { Database, RecalcDay } from "@biometric/db";
import { pickEmployeeForPin, type PinCandidate } from "@biometric/shared";
import { localToUtc } from "./local-time";
import type { DeviceContext, DevicePunch, IngestResult, PunchSource } from "./types";

/** Device context plus the stored secret hash (only the API's push path uses the hash). */
export interface DeviceAuthRow extends DeviceContext {
  secretHash: string | null;
}

function deviceContextQuery(db: Database) {
  return db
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

/** Narrow, unscoped lookup by serial: a device has no login, so only its serial identifies the company. */
export async function findDeviceBySerial(db: Database, serialNumber: string): Promise<DeviceAuthRow | null> {
  const [row] = await deviceContextQuery(db).where(eq(devices.serial_number, serialNumber)).limit(1);
  return row ?? null;
}

/** Context of a device by id (no secret involved). Used by the pull worker. */
export async function loadDeviceContext(db: Database, deviceId: string): Promise<DeviceContext | null> {
  const [row] = await deviceContextQuery(db).where(eq(devices.id, deviceId)).limit(1);
  if (!row) return null;
  const { secretHash: _secretHash, ...ctx } = row;
  return ctx;
}

/**
 * The shared brain of punch collection. Every way a punch can arrive (push endpoint, pull
 * worker, future brand drivers) ends here with the standard punch shape.
 */
export async function storePunches(
  db: Database,
  device: DeviceContext,
  input: DevicePunch[],
  source: PunchSource,
): Promise<IngestResult> {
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
        raw: p.raw ?? p,
        state: p.state ?? "UNKNOWN",
        verify: p.verifyMode ?? null,
      });
    });

    let saved = 0;
    let unmatched = 0;

    if (parsed.length > 0) {
      // Everyone who ever held these PINs: a PIN can be reused after someone leaves, so the
      // owner of each punch is chosen by the punch date (pickEmployeeForPin), never at random.
      const pins = [...new Set(parsed.map((p) => p.pin))];
      const holders = await db
        .select({
          id: employees.id,
          pin: employees.device_pin,
          status: employees.status,
          joinDate: employees.join_date,
          endDate: employees.end_date,
        })
        .from(employees)
        .where(and(eq(employees.organization_id, device.organizationId), inArray(employees.device_pin, pins)));
      const holdersByPin = new Map<string, PinCandidate[]>();
      for (const h of holders) holdersByPin.set(h.pin, [...(holdersByPin.get(h.pin) ?? []), h]);
      const ownerOf = (p: { pin: string; workDate: string }) => pickEmployeeForPin(holdersByPin.get(p.pin) ?? [], p.workDate);

      const inserted = await db
        .insert(punches)
        .values(
          parsed.map((p) => ({
            organization_id: device.organizationId,
            device_id: device.deviceId,
            employee_id: ownerOf(p),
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

      // Queue each affected employee-day for recalculation. A punch can belong to the day
      // before (end of a night shift) or the day after (check-in just before a midnight shift),
      // so those are queued too; the engine decides which day the punch really belongs to.
      const dateByKey = new Map(parsed.map((p) => [`${p.pin}|${p.at.getTime()}`, p.workDate]));
      const days: RecalcDay[] = [];
      for (const r of inserted) {
        if (!r.employeeId || !r.pin) continue;
        const workDate = dateByKey.get(`${r.pin}|${r.at.getTime()}`);
        if (!workDate) continue;
        for (const date of punchRecalcDates(workDate)) {
          days.push({ organization_id: device.organizationId, employee_id: r.employeeId, work_date: date });
        }
      }
      await enqueueRecalcDays(db, days);
    }

    await db.update(devices).set({ last_seen_at: new Date() }).where(eq(devices.id, device.deviceId));

    return {
      received: input.length,
      saved,
      duplicates: parsed.length - saved,
      unmatched,
      rejected,
    };
  });
}
