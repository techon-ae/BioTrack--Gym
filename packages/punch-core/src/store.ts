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
  sql,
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
      syncFromDevice: devices.import_users,
      timezone: branches.timezone,
      orgStatus: organizations.status,
    })
    .from(devices)
    .innerJoin(branches, eq(devices.branch_id, branches.id))
    .innerJoin(organizations, eq(devices.organization_id, organizations.id));
}

/** Narrow, unscoped lookup by serial: a device has no login, so only its serial identifies the company. */
export async function findDeviceBySerial(db: Database, serialNumber: string): Promise<DeviceAuthRow | null> {
  const [row] = await deviceContextQuery(db)
    .where(and(eq(devices.serial_number, serialNumber), sql`${devices.removed_at} IS NULL`))
    .limit(1);
  return row ?? null;
}

/** Context of a device by id (no secret involved). Used by the pull worker. */
export async function loadDeviceContext(db: Database, deviceId: string): Promise<DeviceContext | null> {
  const [row] = await deviceContextQuery(db).where(eq(devices.id, deviceId)).limit(1);
  if (!row) return null;
  const { secretHash: _secretHash, ...ctx } = row;
  return ctx;
}

/** A punch earlier than this comes from a terminal whose clock was reset (they fall back to 2000). */
export const EARLIEST_PUNCH = Date.UTC(2010, 0, 1);
/** A punch further ahead than this comes from a terminal whose clock runs ahead. */
export const MAX_PUNCH_AHEAD_MS = 24 * 60 * 60 * 1000;

/** Why a punch time cannot be right, or null when it is plausible. */
export function implausiblePunchTime(at: Date, now: number = Date.now()): string | null {
  if (at.getTime() < EARLIEST_PUNCH) return "Device clock looks wrong: the time is before 2010";
  if (at.getTime() > now + MAX_PUNCH_AHEAD_MS) return "Device clock looks wrong: the time is in the future";
  return null;
}

/**
 * The shared brain of punch collection. Every way a punch can arrive (push endpoint, pull
 * worker, live link, Timmy WebSocket) ends here with the standard punch shape.
 *
 * A punch with an impossible time (a terminal clock reset to 2000, or running days ahead) is not
 * stored: it is reported back in `rejected` and the device is flagged in `last_sync_error`. The
 * terminal still holds it, since nothing ever deletes records on a terminal.
 */
export async function storePunches(
  db: Database,
  device: DeviceContext,
  input: DevicePunch[],
  source: PunchSource,
): Promise<IngestResult> {
  // The device's sync switch is off: nothing it sends is stored (the terminal keeps everything).
  if (device.syncFromDevice === false) return { received: input.length, saved: 0, duplicates: 0, unmatched: 0, rejected: [] };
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

    const now = Date.now();
    input.forEach((p, index) => {
      const when = localToUtc(p.time, device.timezone);
      if (!when) {
        rejected.push({ index, reason: "Invalid time" });
        return;
      }
      const wrongClock = implausiblePunchTime(when.at, now);
      if (wrongClock) {
        rejected.push({ index, reason: `${wrongClock} (${p.time})` });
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

    // The punches and their recalculation are saved together: if queueing failed after the
    // insert, a resend would skip the punches as duplicates and they would never be counted.
    if (parsed.length > 0) await db.transaction(async (tx) => {
      // Everyone who ever held these PINs: a PIN can be reused after someone leaves, so the
      // owner of each punch is chosen by the punch date (pickEmployeeForPin), never at random.
      const pins = [...new Set(parsed.map((p) => p.pin))];
      const holders = await tx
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

      const inserted = await tx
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
      await enqueueRecalcDays(tx, days);
    });

    // Flag a terminal whose clock is wrong, so the Devices page shows it; a good batch leaves the flag as it is.
    const clockProblem = rejected.find((r) => r.reason.startsWith("Device clock looks wrong"));
    await db
      .update(devices)
      .set({
        last_seen_at: new Date(),
        ...(clockProblem && { last_sync_error: `${rejected.length} punch(es) not saved. ${clockProblem.reason}. Set the terminal's date and time.` }),
      })
      .where(eq(devices.id, device.deviceId));

    return {
      received: input.length,
      saved,
      duplicates: parsed.length - saved,
      unmatched,
      rejected,
    };
  });
}
