import { devices, eq, sql } from "@biometric/db";
import type { Database } from "@biometric/db";
import { loadDeviceContext, localToUtc, storePunches } from "@biometric/punch-core";
import type { PullDriver } from "@biometric/punch-core";

interface ClaimedDevice {
  id: string;
  ip_address: string | null;
  port: number;
  protocol: string;
  device_password: string | null;
  last_sync_at: Date | null;
}

const CHUNK = 500;
/** Re-read this much history on every pull; duplicates are skipped, so overlap is harmless. */
const OVERLAP_MS = 24 * 60 * 60 * 1000;
const RETRY_AFTER_FAILURE_SECONDS = 300;
const LEASE_SECONDS = 600;
/** The API's live link stamps `live_link_at` every 20 s; older than this means the link is down. */
const LIVE_LINK_FRESH_SECONDS = 90;

const log = (msg: string) => console.log(`[worker] ${msg}`);
const warn = (msg: string) => console.warn(`[worker] ${msg}`);

/**
 * Every tick it claims due PULL devices of ALL companies (FOR UPDATE SKIP LOCKED + a lease,
 * so several worker copies never pull the same device), downloads their punches through the
 * protocol driver and hands them to `storePunches`.
 */
export class PullScheduler {
  private readonly drivers = new Map<string, PullDriver>();
  private timer?: NodeJS.Timeout;
  private running = false;

  private readonly intervalSeconds = Number(process.env.PULL_INTERVAL_SECONDS) || 60;
  private readonly concurrency = Number(process.env.PULL_CONCURRENCY) || 5;
  /**
   * A terminal whose punches already arrive over the API's live link is still pulled, as a safety
   * net, but only this often: each pull opens another session, and terminals allow only a few.
   */
  private readonly liveIntervalSeconds = Number(process.env.PULL_LIVE_INTERVAL_SECONDS) || 900;

  constructor(private readonly db: Database) {}

  registerDriver(driver: PullDriver) {
    this.drivers.set(driver.protocol, driver);
  }

  start() {
    log(`Pull worker started (every ${this.intervalSeconds}s, ${this.concurrency} devices at a time)`);
    void this.tick();
    this.timer = setInterval(() => void this.tick(), this.intervalSeconds * 1000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  /** One pass over every due device. Never overlaps with itself. */
  async tick(): Promise<{ devices: number; saved: number; failed: number }> {
    const totals = { devices: 0, saved: 0, failed: 0 };
    if (this.running) return totals;
    this.running = true;
    try {
      for (;;) {
        const batch = await this.claim(this.concurrency);
        if (batch.length === 0) break;
        const results = await Promise.all(batch.map((d) => this.pullOne(d)));
        for (const r of results) {
          totals.devices += 1;
          totals.saved += r.saved;
          if (r.failed) totals.failed += 1;
        }
      }
    } catch (err) {
      console.error(`[worker] Pull tick failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.running = false;
    }
    if (totals.devices > 0) {
      log(`Pulled ${totals.devices} device(s): ${totals.saved} new punches, ${totals.failed} failed`);
    }
    return totals;
  }

  /** Atomically takes up to `limit` due devices and leases them to this worker. */
  private async claim(limit: number): Promise<ClaimedDevice[]> {
    const result = await this.db.execute(sql`
      UPDATE devices SET pull_lease_until = now() + make_interval(secs => ${LEASE_SECONDS}::int)
      WHERE id IN (
        SELECT id FROM devices
        WHERE connection_mode = 'PULL' AND is_active
          AND (pull_lease_until IS NULL OR pull_lease_until < now())
          AND (last_sync_at IS NULL OR last_sync_at < now() - make_interval(secs => (
            CASE WHEN live_link_at > now() - make_interval(secs => ${LIVE_LINK_FRESH_SECONDS}::int)
                 THEN ${this.liveIntervalSeconds}::int ELSE ${this.intervalSeconds}::int END)))
        ORDER BY last_sync_at NULLS FIRST
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id, ip_address, port, protocol, device_password, last_sync_at
    `);
    // Raw SQL returns timestamps as text; turn them into Dates.
    return (result.rows as unknown as (Omit<ClaimedDevice, "last_sync_at"> & { last_sync_at: string | Date | null })[]).map((r) => ({
      ...r,
      last_sync_at: r.last_sync_at ? new Date(r.last_sync_at) : null,
    }));
  }

  private async pullOne(device: ClaimedDevice): Promise<{ saved: number; failed: boolean }> {
    const startedAt = new Date();
    try {
      const ctx = await loadDeviceContext(this.db, device.id);
      if (!ctx) throw new Error("Device no longer exists");
      if (ctx.orgStatus === "CANCELLED") throw new Error("Company account is cancelled");
      if (!device.ip_address) throw new Error("Device has no IP address");
      const driver = this.drivers.get(device.protocol);
      if (!driver) throw new Error(`No pull driver for protocol ${device.protocol}`);

      const fetched = await driver.fetch({
        ip: device.ip_address,
        port: device.port,
        password: device.device_password,
        since: device.last_sync_at ? new Date(device.last_sync_at.getTime() - OVERLAP_MS) : null,
      });

      const cutoff = device.last_sync_at ? device.last_sync_at.getTime() - OVERLAP_MS : null;
      const fresh =
        cutoff === null
          ? fetched
          : fetched.filter((p) => {
              const when = localToUtc(p.time, ctx.timezone);
              return !when || when.at.getTime() >= cutoff; // keep invalid ones so they are reported, not lost
            });

      let saved = 0;
      let skipped = 0;
      let reason = "";
      for (let i = 0; i < fresh.length; i += CHUNK) {
        const result = await storePunches(this.db, ctx, fresh.slice(i, i + CHUNK), "DEVICE_PULL");
        saved += result.saved;
        skipped += result.rejected.length;
        // A wrong clock says more than a badly written time, so it wins as the reason shown.
        const first = result.rejected.find((r) => r.reason.startsWith("Device clock")) ?? result.rejected[0];
        if (first && (!reason || first.reason.startsWith("Device clock"))) reason = first.reason;
      }

      // Stamp with the START time so punches made while we were downloading are re-read next time.
      // A pull that answered proves the device is reachable, so it counts as seen even with no new punches.
      await this.db
        .update(devices)
        .set({
          last_sync_at: startedAt,
          last_seen_at: new Date(),
          last_sync_error: skipped > 0 ? `${skipped} punch(es) not saved. ${reason}.` : null,
          pull_lease_until: null,
        })
        .where(eq(devices.id, device.id));
      return { saved, failed: false };
    } catch (err) {
      const message = (err instanceof Error ? err.message : String(err)).slice(0, 500);
      warn(`Pull failed for device ${device.id}: ${message}`);
      await this.db
        .update(devices)
        .set({
          last_sync_error: message,
          // Back off: do not hammer an unreachable device every tick.
          pull_lease_until: sql`now() + make_interval(secs => ${RETRY_AFTER_FAILURE_SECONDS}::int)`,
        })
        .where(eq(devices.id, device.id))
        .catch(() => undefined);
      return { saved: 0, failed: true };
    }
  }
}
