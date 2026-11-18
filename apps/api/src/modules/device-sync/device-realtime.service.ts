import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { devices, eq, inArray } from "@biometric/db";
import { loadDeviceContext, openZkRealtime, storePunches, type DeviceContext, type DevicePunch, type ZkRealtimeLink } from "@biometric/punch-core";
import { DatabaseService } from "../../database/database.service";
import { PunchEventsService } from "../punches/punch-events.service";
import { DeviceSyncService, type SyncDevice } from "./device-sync.service";
import { DeviceLiveStatus } from "./device-sync-signal";

/** How often the list of terminals is checked, and dropped links are retried. */
const REFRESH_MS = 15_000;
const RETRY_BASE_MS = 5_000;
const RETRY_MAX_MS = 60_000;
/** A device with an open live link is marked "seen" this often, so the app shows it online only while the link is up. */
const HEARTBEAT_MS = 20_000;

interface Link {
  device: SyncDevice;
  link: ZkRealtimeLink | null;
  connecting: boolean;
  retryAt: number;
  failures: number;
  context: DeviceContext | null;
  /** Punches of one terminal are saved one after the other, in the order they happened. */
  queue: Promise<void>;
}

/**
 * Live punches: keeps one TCP connection open to every PULL terminal. The terminal sends each
 * punch the moment it happens; it is saved at once (same `storePunches` as everything else),
 * attendance is queued for recalculation, and open browsers are told through the punch stream.
 *
 * The periodic pull stays on as the safety net: a punch missed while a link was down is read
 * later, and a punch seen twice is stored once (unique on device, PIN and time).
 * DEVICE_REALTIME=false switches this off.
 */
@Injectable()
export class DeviceRealtimeService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(DeviceRealtimeService.name);
  private readonly links = new Map<string, Link>();
  private readonly reported = new Set<string>();
  private timer: NodeJS.Timeout | null = null;
  private heartbeat: NodeJS.Timeout | null = null;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly sync: DeviceSyncService,
    private readonly punchEvents: PunchEventsService,
    private readonly live: DeviceLiveStatus
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  onModuleInit() {
    if (String(process.env.DEVICE_REALTIME ?? "true").toLowerCase() === "false") {
      this.log.log("Live punches from terminals are off (DEVICE_REALTIME=false)");
      return;
    }
    setTimeout(() => void this.refresh(), 10_000).unref();
    this.timer = setInterval(() => void this.refresh(), REFRESH_MS);
    this.timer.unref();
    this.heartbeat = setInterval(() => void this.touchLive(), HEARTBEAT_MS);
    this.heartbeat.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.heartbeat) clearInterval(this.heartbeat);
    for (const state of this.links.values()) state.link?.close();
    this.links.clear();
  }

  private async touchLive() {
    const ids = [...this.links.entries()].filter(([, s]) => s.link).map(([id]) => id);
    if (ids.length === 0) return;
    try {
      // live_link_at tells the pull worker the punches are already arriving live, so it reads less often.
      const now = new Date();
      await this.db.update(devices).set({ last_seen_at: now, live_link_at: now }).where(inArray(devices.id, ids));
    } catch (err) {
      this.log.warn(`Could not record device heartbeat: ${err instanceof Error ? err.message : err}`);
    }
  }

  private async refresh() {
    let list: SyncDevice[];
    try {
      // Live punches over the ZKTeco socket only; Timmy devices are read by the pull worker.
      list = (await this.sync.pullDevices()).filter((d) => d.protocol === "ZKTECO_PULL");
    } catch (err) {
      this.log.warn(`Could not list devices for live punches: ${err instanceof Error ? err.message : err}`);
      return;
    }

    const wanted = new Map(list.map((d) => [d.id, d]));
    for (const [id, state] of this.links) {
      const next = wanted.get(id);
      if (!next || next.ip !== state.device.ip || next.port !== state.device.port) {
        state.link?.close();
        this.links.delete(id);
      }
    }
    for (const device of list) {
      if (!this.links.has(device.id)) {
        this.links.set(device.id, { device, link: null, connecting: false, retryAt: 0, failures: 0, context: null, queue: Promise.resolve() });
      }
    }
    for (const state of this.links.values()) {
      if (!state.link && !state.connecting && Date.now() >= state.retryAt) void this.connect(state);
    }
  }

  private retryDelay(failures: number) {
    return Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.min(failures, 4));
  }

  private async connect(state: Link) {
    const { device } = state;
    state.connecting = true;
    try {
      state.context = await loadDeviceContext(this.db, device.id);
      if (!state.context) throw new Error("Device no longer exists");
      state.link = await openZkRealtime(
        { ip: device.ip, port: device.port },
        {
          onPunch: (punch) => this.enqueue(state, punch),
          onClose: (reason) => {
            state.link = null;
            this.live.set(device.id, device.organizationId, false);
            state.failures += 1;
            state.retryAt = Date.now() + this.retryDelay(state.failures);
            this.log.warn(`Live link to ${device.ip} ended (${reason}); retrying`);
          },
        }
      );
      state.failures = 0;
      this.live.set(device.id, device.organizationId, true);
      void this.touchLive();
      this.reported.delete(device.id);
      this.log.log(`Live punches connected to ${device.ip}:${device.port}`);
    } catch (err) {
      this.live.set(device.id, device.organizationId, false);
      state.failures += 1;
      state.retryAt = Date.now() + this.retryDelay(state.failures);
      if (!this.reported.has(device.id)) {
        this.reported.add(device.id);
        this.log.warn(`Live punches could not connect to ${device.ip}: ${err instanceof Error ? err.message : err}`);
      }
    } finally {
      state.connecting = false;
    }
  }

  private enqueue(state: Link, punch: DevicePunch) {
    state.queue = state.queue.then(() => this.save(state, punch)).catch((err) => {
      this.log.warn(`Could not save a live punch from ${state.device.ip}: ${err instanceof Error ? err.message : err}`);
    });
  }

  private async save(state: Link, punch: DevicePunch) {
    const context = state.context;
    if (!context || context.orgStatus === "CANCELLED") return;
    const result = await storePunches(this.db, context, [punch], "DEVICE_PULL");
    await this.db.update(devices).set({ last_seen_at: new Date() }).where(eq(devices.id, state.device.id));
    if (result.saved > 0) {
      this.punchEvents.punchesSaved(state.device.organizationId);
      this.log.log(`Live punch Employee ID ${punch.pin} at ${punch.time} from ${state.device.ip}`);
    }
  }
}
