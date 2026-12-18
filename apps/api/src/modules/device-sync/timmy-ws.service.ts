import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import type { Server } from "http";
import { and, branches, device_removals, devices, member_photos, members, eq, organizations, runWithTenant, sql, errorText } from "@biometric/db";
import { storePunches, timmyVerifyMode, type DeviceContext, type DevicePunch } from "@biometric/punch-core";
import { MEMBER_PHOTO_MAX_BYTES, deviceName } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { PunchEventsService } from "../punches/punch-events.service";
import { DeviceSyncService } from "./device-sync.service";
import { DeviceLiveStatus, DeviceSyncSignal } from "./device-sync-signal";
import { MiniSocket, startMiniWsServer } from "./mini-ws";

/** WebSocket terminals are pinged this often; one that answered pings and then goes silent is gone. */
const HEARTBEAT_MS = 5_000;
const WS_SILENCE_LIMIT_MS = 15_000;
/** How often an open connection is written to `last_seen_at`. */
const TOUCH_MS = 20_000;
const USER_FLUSH_MS = 2000;
const MAX_LIST_PAGES = 200;
/** Safety stop for a terminal that never ends its history pages. */
const MAX_HISTORY_PAGES = 5000;
const PUSH_BATCH = 50;
/** Device ID 99999999 is an "unknown face" record; ID 0 is a door event with no person (such as the exit button). Neither is a punch. */
const UNKNOWN_ID = 99999999;

// One public listener serves every client's terminals, so strangers and scanners are cut off early.
/** A connection must say who it is (`reg`) within this time. */
const REG_TIMEOUT_MS = 20_000;
/** A terminal that talks in plain web requests (domain mode) counts as offline after this long without one. */
const HTTP_OFFLINE_MS = 15_000;
/** This many refused attempts from one address within the window bans it for BAN_MS. */
const MAX_REFUSALS = 10;
const REFUSAL_WINDOW_MS = 10 * 60_000;
const BAN_MS = 15 * 60_000;
/** An office can have many terminals behind one public address, so this is generous. */
const MAX_CONNECTIONS_PER_ADDRESS = 100;

interface DeviceRow {
  id: string;
  organizationId: string;
  branchId: string;
  protocol: string;
  isActive: boolean;
  timezone: string;
  orgStatus: string;
  name: string;
  /** People sent by the terminal with no member become members (the device's "import" switch). */
  importUsers: boolean;
  /** When the terminal's whole punch history was last read (null = never, so it is asked for once). */
  lastSyncAt: Date | null;
}

/** What a link needs from its connection: a WebSocket, or the queue of commands for a terminal that talks in web requests. */
interface LinkSocket {
  readonly remote: string;
  send(text: string): void;
  ping(): void;
  close(): void;
}

/** For a terminal that only makes web requests: commands wait here and ride on the next reply (`checklive`). */
class HttpOutbox implements LinkSocket {
  private readonly queue: string[] = [];
  constructor(readonly remote: string) {}
  send(text: string) {
    this.queue.push(text);
  }
  ping() {}
  close() {
    this.queue.length = 0;
  }
  take(): string | null {
    return this.queue.shift() ?? null;
  }
}

interface Link {
  socket: LinkSocket;
  serial: string;
  dev: DeviceRow;
  ctx: DeviceContext;
  /** IDs known to be on the terminal (read from its user list and uploads). */
  known: Set<string>;
  /** First credential number seen per PIN in the user list: `getuserinfo` needs one to return the person's name. */
  backupnums: Map<string, number>;
  /** The terminal's whole user list has been read, so it is safe to add people who are missing. */
  listRead: boolean;
  listPages: number;
  /** When the user list was last asked for over web requests (it is asked again while no answer has been handled). */
  listAskedAt?: number;
  /** The whole punch history (`getalllog`) has been asked for in this session, and how many pages came back. */
  historyAsked?: boolean;
  historyPages?: number;
  /** User-list pages already seen ("pin:credential"), so a page with nothing new ends the paging. */
  listSeen?: Set<string>;
  /** PINs of the `deleteuser` commands sent and not answered yet, oldest first (answers come in order). */
  removalsAsked?: string[];
  /** PINs the terminal refused to delete on this connection. */
  removalsRefused?: Set<string>;
  /** PINs that have a face on the terminal (credential 50 in its user list). */
  faces?: Set<string>;
  /** Face photos asked for from the terminal in this session (so each is asked once). */
  photoAsked?: Set<string>;
  /** Face photos sent to the terminal in this session, and the PINs still waiting for its answer (oldest first). */
  photoTried?: Set<string>;
  photoSent?: string[];
  pendingUsers: Map<string, string>;
  /** PINs of each `setusername` sent and not answered yet, oldest first (the terminal answers in order). */
  sentBatches: string[][];
  flushTimer?: NodeJS.Timeout;
  heartbeat?: NodeJS.Timeout;
  /** PINs this connection has already told to stay switched off (`enableuser` flag 0). */
  disabled?: Set<string>;
  /** The rule is off and this connection has already told everyone on the terminal to be switched on. */
  enabledAll?: boolean;
  /** A door-access pass is running for this link. */
  gating?: boolean;
  /** `opendoor` commands sent and not answered yet, oldest first (answers come in order). */
  doorWaiters?: ((answer: Json) => void)[];
}

type Json = Record<string, unknown>;

/** "2026-11-16 10:50:00" in a time zone: the terminal sets its clock from it. */
const clockIn = (timeZone: string, at = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(at)
    .replace("T", " ");

/**
 * Timmy "websocket+json" terminals connect OUT to this server (so they can sit behind any router, with
 * no open ports at the office). They send:
 *   reg      - who they are (serial number)         -> we answer with the time
 *   sendlog  - punches, live                         -> stored like every other punch
 *   senduser - people stored on the terminal         -> become members when unknown
 * and we may ask for `getuserlist` and add NEW people with `setusername`.
 *
 * Safe by design: only devices registered in the app (by serial number, protocol TIMMY_WS) are accepted.
 * Nothing here ever deletes, cleans, initialises or reboots a terminal, and a person already on the
 * terminal is never overwritten.
 *
 * Listens on DEVICE_WS_PORT (default 7788; 0 turns it off). Put TLS in front of it (reverse proxy) when it
 * is reachable from the internet.
 */
@Injectable()
export class TimmyWsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(TimmyWsService.name);
  private server: Server | null = null;
  private readonly links = new Map<string, Link>();
  /** Source address -> refused attempts (see MAX_REFUSALS). */
  private readonly refusals = new Map<string, { count: number; since: number; bannedUntil: number }>();
  /** Source address -> open connections. */
  private readonly openByAddress = new Map<string, number>();
  /** Terminals that talk in plain web requests: when last heard, and the timer that marks them offline. */
  private readonly httpSeen = new Map<string, { timer: NodeJS.Timeout; touchedAt: number }>();

  private removalTimer?: NodeJS.Timeout;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly punchEvents: PunchEventsService,
    private readonly sync: DeviceSyncService,
    private readonly signal: DeviceSyncSignal,
    private readonly live: DeviceLiveStatus
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  onModuleInit() {
    const port = Number(process.env.DEVICE_WS_PORT ?? 7788);
    if (!Number.isFinite(port) || port <= 0) return;
    this.signal.onRequest((organizationId) => void this.pushOrganization(organizationId));
    this.signal.onRemoval((organizationId, branchId, pin) => void this.onPersonRemoved(organizationId, branchId, pin));
    this.server = startMiniWsServer(port, (socket) => this.accept(socket), "0.0.0.0", (body, address) => this.handleHttp(body, address));
    this.server.on("error", (err) => this.log.error(`Device WebSocket server could not start on port ${port}: ${err.message}`));
    this.log.log(`Device WebSocket server listening on port ${port}`);
    // An employment ends at midnight without anyone changing anything, so connected terminals are checked on a timer too.
    const seconds = Number(process.env.DEVICE_USER_SYNC_SECONDS ?? 60);
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    this.removalTimer = setInterval(() => {
      for (const link of this.links.values()) {
        if (!link.listRead) continue;
        void this.queueRemovals(link);
        void this.gateAccess(link);
      }
    }, seconds * 1000);
    this.removalTimer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.removalTimer);
    for (const link of this.links.values()) this.drop(link);
    this.server?.close();
  }

  private isBanned(address: string) {
    const r = this.refusals.get(address);
    return !!r && r.bannedUntil > Date.now();
  }

  /** Counts a refused attempt; too many in a short time ban the address for a while. */
  private noteRefusal(address: string) {
    const now = Date.now();
    const r = this.refusals.get(address);
    if (!r || now - r.since > REFUSAL_WINDOW_MS) {
      this.refusals.set(address, { count: 1, since: now, bannedUntil: 0 });
      return;
    }
    r.count += 1;
    if (r.count >= MAX_REFUSALS && r.bannedUntil < now) {
      r.bannedUntil = now + BAN_MS;
      this.log.warn(`Address ${address} sent ${r.count} refused requests: ignored for ${BAN_MS / 60_000} minutes`);
    }
    if (this.refusals.size > 5000) {
      for (const [k, v] of this.refusals) if (v.bannedUntil < now && now - v.since > REFUSAL_WINDOW_MS) this.refusals.delete(k);
    }
  }

  private accept(socket: MiniSocket) {
    const address = socket.remote;
    if (this.isBanned(address) || (this.openByAddress.get(address) ?? 0) >= MAX_CONNECTIONS_PER_ADDRESS) {
      socket.close();
      return;
    }
    this.openByAddress.set(address, (this.openByAddress.get(address) ?? 0) + 1);
    let link: Link | null = null;
    // A connection that never says who it is (a scanner, a browser) is dropped.
    const regTimer = setTimeout(() => {
      if (!link) socket.close();
    }, REG_TIMEOUT_MS);
    regTimer.unref();
    // Messages of one terminal are handled one at a time, in the order they arrived.
    let chain: Promise<void> = Promise.resolve();
    socket.onMessage((text) => {
      chain = chain
        .then(async () => {
          link = (await this.handle(socket, link, text)) ?? link;
        })
        .catch((err) => this.log.warn(`Message from ${socket.remote} failed: ${errorText(err)}`));
    });
    socket.onClose(() => {
      clearTimeout(regTimer);
      const n = (this.openByAddress.get(address) ?? 1) - 1;
      if (n <= 0) this.openByAddress.delete(address);
      else this.openByAddress.set(address, n);
      if (link) this.drop(link);
    });
  }

  private drop(link: Link) {
    clearInterval(link.heartbeat);
    clearTimeout(link.flushTimer);
    if (this.links.get(link.serial)?.socket === link.socket) {
      this.links.delete(link.serial);
      this.live.set(link.dev.id, link.dev.organizationId, false);
    }
  }

  /** Handles one message; returns the link once the terminal has registered. */
  private async handle(socket: MiniSocket, link: Link | null, text: string): Promise<Link | null> {
    let msg: Json;
    try {
      msg = JSON.parse(text.replace(/,\s*]/g, "]")) as Json;
    } catch {
      return null;
    }

    if (msg.cmd === "reg") return this.onReg(socket, msg);

    if (!link) {
      // Anything before a successful `reg` is refused.
      this.noteRefusal(socket.remote);
      if (typeof msg.cmd === "string") socket.send(JSON.stringify({ ret: msg.cmd, result: false, reason: 1 }));
      return null;
    }

    if (msg.cmd === "sendlog") await this.onSendLog(link, msg);
    else if (msg.cmd === "senduser") this.onSendUser(link, msg);
    else if (msg.ret === "getuserlist") this.onUserList(link, msg);
    else if (msg.ret === "getuserinfo") await this.onUserInfo(link, msg);
    else if (msg.ret === "getalllog" || msg.ret === "getnewlog") await this.onHistory(link, msg);
    else if (typeof msg.ret === "string") this.onReply(link, msg);
    return null;
  }

  // ---------------------------------------------------------------- reg

  private async lookup(serial: string): Promise<DeviceRow | null> {
    const [row] = await this.db
      .select({
        id: devices.id,
        organizationId: devices.organization_id,
        branchId: devices.branch_id,
        protocol: devices.protocol,
        isActive: devices.is_active,
        timezone: branches.timezone,
        orgStatus: organizations.status,
        name: devices.name,
        importUsers: devices.import_users,
        lastSyncAt: devices.last_sync_at,
      })
      .from(devices)
      .innerJoin(branches, eq(devices.branch_id, branches.id))
      .innerJoin(organizations, eq(devices.organization_id, organizations.id))
      .where(and(eq(devices.serial_number, serial), sql`${devices.removed_at} IS NULL`))
      .limit(1);
    return row ?? null;
  }

  private async onReg(socket: MiniSocket, msg: Json): Promise<Link | null> {
    const serial = typeof msg.sn === "string" ? msg.sn.trim() : "";
    const dev = serial ? await this.lookup(serial) : null;
    if (!dev || dev.protocol !== "TIMMY_WS" || !dev.isActive || dev.orgStatus === "CANCELLED") {
      this.log.warn(`Refused terminal "${serial || "?"}" from ${socket.remote}: not a registered, active Timmy (WebSocket) device`);
      this.noteRefusal(socket.remote);
      socket.send(JSON.stringify({ ret: "reg", result: false, reason: 1 }));
      socket.close();
      return null;
    }

    const old = this.links.get(serial);
    if (old && old.socket !== socket) {
      this.drop(old);
      old.socket.close();
    }
    const link: Link = {
      socket,
      serial,
      dev,
      ctx: { deviceId: dev.id, organizationId: dev.organizationId, timezone: dev.timezone, orgStatus: dev.orgStatus, isActive: dev.isActive, syncFromDevice: dev.importUsers },
      known: new Set(),
      backupnums: new Map(),
      listRead: false,
      listPages: 0,
      pendingUsers: new Map(),
      sentBatches: [],
    };
    this.links.set(serial, link);
    this.live.set(dev.id, dev.organizationId, true);

    socket.send(JSON.stringify({ ret: "reg", result: true, cloudtime: clockIn(dev.timezone) }));
    this.log.log(`Terminal ${serial} (${dev.name}) connected from ${socket.remote}`);

    await this.touch(link, true);
    let touchedAt = Date.now();
    link.heartbeat = setInterval(() => {
      // A pulled cable or power cut sends no close: notice the silence. Only for firmware that answers
      // pings, so a terminal that never does is not dropped while healthy.
      if (socket.answersPings && Date.now() - socket.lastHeardAt > WS_SILENCE_LIMIT_MS) {
        this.log.warn(`Terminal ${serial} stopped answering; closing its connection`);
        socket.terminate();
        return;
      }
      socket.ping();
      if (Date.now() - touchedAt >= TOUCH_MS) {
        touchedAt = Date.now();
        void this.touch(link, false);
      }
    }, HEARTBEAT_MS);
    link.heartbeat.unref();

    // Learn who is already on the terminal before adding anyone.
    socket.send(JSON.stringify({ cmd: "getuserlist", stn: true }));
    return link;
  }

  /** The device counts as seen while its connection is open. */
  private async touch(link: Link, clearError: boolean) {
    try {
      await runWithTenant(link.dev.organizationId, () =>
        this.db
          .update(devices)
          .set({ last_seen_at: new Date(), ...(clearError && { last_sync_error: null }) })
          .where(eq(devices.id, link.dev.id))
      );
    } catch (err) {
      this.log.warn(`Could not record the heartbeat of ${link.serial}: ${errorText(err)}`);
    }
  }

  // ---------------------------------------------------------------- punches

  private async onSendLog(link: Link, msg: Json) {
    link.socket.send(JSON.stringify(await this.storeLog(link.ctx, link.dev, link.serial, msg)));
  }

  /** Saves the punches of a `sendlog` message and returns the reply the terminal expects (WebSocket and web request alike). */
  private async storeLog(ctx: DeviceContext, dev: DeviceRow, serial: string, msg: Json): Promise<Json> {
    const records = Array.isArray(msg.record) ? (msg.record as Json[]) : [];
    const punches: DevicePunch[] = [];
    for (const r of records) {
      const id = r.enrollid;
      if (id === undefined || id === null || Number(id) === 0 || Number(id) === UNKNOWN_ID || !r.time) continue;
      const { image: _image, ...raw } = r;
      punches.push({ pin: String(id), time: String(r.time).slice(0, 19), verifyMode: timmyVerifyMode(r.mode), raw });
    }

    try {
      if (punches.length > 0) {
        const result = await storePunches(this.db, ctx, punches, "DEVICE_PUSH");
        if (result.saved > 0) this.punchEvents.punchesSaved(dev.organizationId);
      }
    } catch (err) {
      // The terminal keeps the records and sends them again.
      this.log.warn(`Could not store punches from ${serial}: ${errorText(err)}`);
      return { ret: "sendlog", result: false, reason: 1 };
    }

    const reply: Json = { ret: "sendlog", result: true, cloudtime: clockIn(dev.timezone) };
    if (msg.logindex !== undefined && Number(msg.logindex) >= 0) {
      reply.count = msg.count;
      reply.logindex = msg.logindex;
    }
    return reply;
  }

  // ---------------------------------------------------------------- terminals that talk in plain web requests

  /**
   * A terminal set to a DOMAIN NAME sends the same JSON messages as over WebSocket, but as `POST /pub/api`
   * (seen on a real AiFace terminal, firmware ai806_fp06v_v5.22), about every 3 s: `reg` first, then
   * `checklive` ({cmd, sn, time}) as a keep-alive, and `sendlog` for punches. The reply to each request is
   * the response body. Handled:
   *   reg / sendlog / senduser - answered like over WebSocket;
   *   checklive (and any other command) - answered with a waiting command when there is one (the first is
   *     `getuserlist`, then `setusername` for missing people), else with an acknowledgement;
   *   {ret: ...} - the terminal's answer to such a command, handled like over WebSocket.
   * Whether this terminal accepts a command in the reply to `checklive` is a hypothesis taken from the WebSocket
   * protocol; it is verified from the logs ("Sent ... in a web reply" followed by a {ret} request, or not).
   */
  private async handleHttp(body: string, address: string): Promise<{ status: number; body: string }> {
    if (this.isBanned(address)) return { status: 403, body: JSON.stringify({ result: false, reason: 1 }) };
    let msg: Json;
    try {
      msg = JSON.parse(body.replace(/,\s*]/g, "]")) as Json;
    } catch {
      this.noteRefusal(address);
      return { status: 400, body: JSON.stringify({ result: false, reason: 1 }) };
    }
    const cmd = typeof msg.cmd === "string" ? msg.cmd : "";
    const ret = typeof msg.ret === "string" ? msg.ret : "";
    const kind = cmd || ret;
    const serial = typeof msg.sn === "string" ? msg.sn.trim() : "";
    const dev = serial ? await this.lookup(serial) : null;
    if (!kind || !dev || dev.protocol !== "TIMMY_WS" || !dev.isActive || dev.orgStatus === "CANCELLED") {
      this.log.warn(`Refused web request from terminal "${serial || "?"}" at ${address}: not a registered, active Timmy device`);
      this.noteRefusal(address);
      return { status: 200, body: JSON.stringify({ ret: kind || "reg", result: false, reason: 1 }) };
    }

    const link = this.httpLink(dev, serial, address);
    this.markSeen(link);
    const outbox = link.socket as HttpOutbox;
    const ack = (name: string): Json => ({ ret: name, result: true, cloudtime: clockIn(dev.timezone) });

    let reply: Json | string;
    if (cmd === "sendlog") {
      reply = await this.storeLog(link.ctx, dev, serial, msg);
    } else if (cmd === "senduser") {
      const id = msg.enrollid;
      if (id !== undefined && id !== null && Number(id) !== 0 && Number(id) !== UNKNOWN_ID) {
        await this.importOne(link, String(id), typeof msg.name === "string" ? msg.name.trim() : "");
      }
      reply = ack("senduser");
    } else if (ret) {
      // The terminal's answer to a command we gave it in an earlier reply.
      if (ret === "getuserlist") this.onUserList(link, msg);
      else if (ret === "getuserinfo") await this.onUserInfo(link, msg);
      else if (ret === "getalllog" || ret === "getnewlog") await this.onHistory(link, msg);
      else this.onReply(link, msg);
      // Commands never ride on this reply: the terminal hangs up right after sending an answer, so a command
      // placed here would be taken from the queue and lost (every second command was lost before). They go out
      // on the reply to the next checklive.
      reply = ack(ret);
    } else if (cmd === "reg") {
      reply = ack("reg"); // the terminal sets its clock from this; commands follow on the next checklive
    } else {
      // The first user-list request, or its answer, can get lost: ask again until an answer has been handled.
      if (!link.listRead && link.listPages === 0 && Date.now() - (link.listAskedAt ?? 0) > 30_000) {
        link.listAskedAt = Date.now();
        outbox.send(JSON.stringify({ cmd: "getuserlist", stn: true }));
      }
      reply = outbox.take() ?? ack(cmd);
    }
    if (typeof reply === "string") this.log.log(`Sent ${reply.slice(0, 80)} to terminal ${serial} in a web reply`);
    return { status: 200, body: typeof reply === "string" ? reply : JSON.stringify(reply) };
  }

  /** Creates the member for one person the terminal reported (only while the device's import switch is on). */
  private async importOne(link: Link, pin: string, name: string) {
    link.known.add(pin);
    // Deleted in the app and not yet removed from this terminal: do not bring the person back.
    if ((await this.openRemovalPins(link.dev.organizationId, link.dev.branchId)).has(pin)) return;
    try {
      await runWithTenant(link.dev.organizationId, () =>
        this.sync.importUsers(
          { organizationId: link.dev.organizationId, branchId: link.dev.branchId, ip: link.serial, importUsers: link.dev.importUsers },
          [{ pin, name, isDeviceAdmin: false, cardNumber: null }]
        )
      );
    } catch (err) {
      this.log.warn(`Could not import User ID ${pin} from ${link.serial}: ${errorText(err)}`);
    }
  }

  /** The terminal's answer to `getuserinfo`: the person's name (its templates in `record` are not kept). */
  private async onUserInfo(link: Link, msg: Json) {
    if (msg.result === false || msg.enrollid === undefined || msg.enrollid === null) return;
    const pin = String(msg.enrollid);
    if (Number(pin) === 0 || Number(pin) === UNKNOWN_ID) return;
    await this.importOne(link, pin, typeof msg.name === "string" ? msg.name.trim() : "");
    // A face (credential 50) comes with its photo: keep it as the member's photo when they have none.
    if (Number(msg.backupnum) === 50) await this.savePhoto(link, pin, msg.record);
  }

  // ---------------------------------------------------------------- face photos

  /** Keeps the face photo a terminal returned as the member's photo. Never replaces a photo that already exists. */
  private async savePhoto(link: Link, pin: string, record: unknown) {
    if (typeof record !== "string" || record.length < 100) return;
    const bytes = Buffer.from(record.replace(/^data:image\/\w+;base64,/, ""), "base64");
    // Only a JPEG within the app's photo limit.
    if (bytes.length < 100 || bytes.length > MEMBER_PHOTO_MAX_BYTES || !(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) return;
    const org = link.dev.organizationId;
    try {
      await runWithTenant(org, async () => {
        const [emp] = await this.db
          .select({ id: members.id })
          .from(members)
          .where(and(eq(members.organization_id, org), eq(members.device_pin, pin)))
          .limit(1);
        if (!emp) return;
        await this.db.insert(member_photos).values({ member_id: emp.id, organization_id: org, content_type: "image/jpeg", data: bytes }).onConflictDoNothing();
      });
    } catch (err) {
      this.log.warn(`Could not keep the face photo of User ID ${pin}: ${errorText(err)}`);
    }
  }

  /** Terminal -> app: asks for the face photo of members of this branch that have none yet and have a face on the terminal. */
  private async requestPhotos(link: Link) {
    const faces = link.faces;
    if (!faces || faces.size === 0) return;
    const org = link.dev.organizationId;
    try {
      const rows = await runWithTenant(org, () =>
        this.db
          .select({ pin: members.device_pin })
          .from(members)
          .leftJoin(member_photos, eq(member_photos.member_id, members.id))
          .where(and(eq(members.organization_id, org), eq(members.branch_id, link.dev.branchId), sql`${member_photos.member_id} IS NULL`))
      );
      link.photoAsked ??= new Set();
      let asked = 0;
      for (const r of rows) {
        if (!/^[0-9]+$/.test(r.pin) || !faces.has(r.pin) || link.photoAsked.has(r.pin)) continue;
        link.photoAsked.add(r.pin);
        link.socket.send(JSON.stringify({ cmd: "getuserinfo", enrollid: Number(r.pin), backupnum: 50 }));
        asked += 1;
      }
      if (asked > 0) this.log.log(`Asked terminal ${link.serial} for the face photos of ${asked} members`);
    } catch (err) {
      this.log.warn(`Could not ask ${link.serial} for face photos: ${errorText(err)}`);
    }
  }

  /**
   * App -> terminal: a member with a photo in the app (JPEG) who is on the terminal but has no face there gets it as their face
   * (`setuserinfo`, credential 50, photo as base64: the terminal builds the face from it). A face already on the terminal is never replaced.
   */
  private async pushPhotos(link: Link) {
    const org = link.dev.organizationId;
    const faces = (link.faces ??= new Set());
    const rows = await runWithTenant(org, () =>
      this.db
        .select({ pin: members.device_pin, first: members.first_name, last: members.last_name, data: member_photos.data })
        .from(members)
        .innerJoin(member_photos, eq(member_photos.member_id, members.id))
        .where(
          and(
            eq(members.organization_id, org),
            eq(members.branch_id, link.dev.branchId),
            eq(members.status, "ACTIVE"),
            eq(member_photos.content_type, "image/jpeg"),
            sql`${members.device_pin} ~ '^[0-9]{1,9}$'`
          )
        )
    );
    link.photoTried ??= new Set();
    link.photoSent ??= [];
    let sent = 0;
    for (const r of rows) {
      if (!link.known.has(r.pin) || faces.has(r.pin) || link.photoTried.has(r.pin)) continue;
      link.photoTried.add(r.pin);
      link.photoSent.push(r.pin);
      link.socket.send(
        JSON.stringify({
          cmd: "setuserinfo",
          enrollid: Number(r.pin),
          name: deviceName([r.first, r.last].filter(Boolean).join(" ")),
          backupnum: 50,
          admin: 0,
          record: Buffer.from(r.data).toString("base64"),
        })
      );
      sent += 1;
    }
    if (sent > 0) this.log.log(`Sent ${sent} face photos to terminal ${link.serial}`);
  }

  // ---------------------------------------------------------------- people deleted in the app

  /** PINs deleted in the app that must still leave the terminals of this branch. */
  private async openRemovalPins(organizationId: string, branchId: string): Promise<Set<string>> {
    try {
      const rows = await runWithTenant(organizationId, () =>
        this.db
          .select({ pin: device_removals.pin })
          .from(device_removals)
          .where(and(eq(device_removals.organization_id, organizationId), eq(device_removals.branch_id, branchId), sql`${device_removals.done_at} IS NULL`))
      );
      return new Set(rows.map((r) => r.pin));
    } catch {
      return new Set();
    }
  }

  private async finishRemoval(organizationId: string, branchId: string, pin: string) {
    await runWithTenant(organizationId, () =>
      this.db
        .update(device_removals)
        .set({ done_at: new Date() })
        .where(and(eq(device_removals.organization_id, organizationId), eq(device_removals.branch_id, branchId), eq(device_removals.pin, pin)))
    );
  }

  /** A member was deleted in the app: remember it, and remove the person from the connected terminals of their branch. */
  private async onPersonRemoved(organizationId: string, branchId: string, pin: string) {
    try {
      await runWithTenant(organizationId, () =>
        this.db
          .insert(device_removals)
          .values({ organization_id: organizationId, branch_id: branchId, pin })
          .onConflictDoUpdate({ target: [device_removals.organization_id, device_removals.branch_id, device_removals.pin], set: { done_at: null, created_at: new Date() } })
      );
    } catch (err) {
      this.log.warn(`Could not remember that User ID ${pin} was deleted: ${errorText(err)}`);
      return;
    }
    for (const link of this.links.values()) {
      if (link.dev.organizationId === organizationId && link.dev.branchId === branchId && link.listRead) void this.queueRemovals(link);
    }
  }

  /**
   * Sends `deleteuser` (backupnum 13 = the whole user) for people who are still on this terminal but were deleted in the
   * app or whose employment has ended. Nobody else is ever removed, one command each.
   */
  private async queueRemovals(link: Link) {
    try {
      await this.removeDeleted(link);
      const leavers = await runWithTenant(link.dev.organizationId, () => this.sync.leaverPins(link.dev.organizationId));
      for (const pin of leavers) if (link.known.has(pin)) this.askRemoval(link, pin, "their employment has ended");
    } catch (err) {
      this.log.warn(`Could not remove people from ${link.serial}: ${errorText(err)}`);
    }
  }

  /** People recorded in device_removals. A PIN that a member owns again is not touched. */
  private async removeDeleted(link: Link) {
    const open = await this.openRemovalPins(link.dev.organizationId, link.dev.branchId);
    if (open.size === 0) return;
    const owners = await runWithTenant(link.dev.organizationId, () =>
      this.db.select({ pin: members.device_pin }).from(members).where(eq(members.organization_id, link.dev.organizationId))
    );
    const owned = new Set(owners.map((r) => r.pin));
    for (const pin of open) {
      if (owned.has(pin) || !link.known.has(pin)) {
        // Someone has this ID again, or the person is not on the terminal (any more): nothing to remove.
        await this.finishRemoval(link.dev.organizationId, link.dev.branchId, pin);
        continue;
      }
      this.askRemoval(link, pin, "the member was deleted in the app");
    }
  }

  private askRemoval(link: Link, pin: string, why: string) {
    link.removalsAsked ??= [];
    // Timmy terminals number people, so an ID with letters cannot be on one. A refused one waits for the next connection.
    if (!/^[0-9]+$/.test(pin) || link.removalsAsked.includes(pin) || link.removalsRefused?.has(pin)) return;
    link.removalsAsked.push(pin);
    link.socket.send(JSON.stringify({ cmd: "deleteuser", enrollid: Number(pin), backupnum: 13 }));
    this.log.warn(`Removing User ID ${pin} from terminal ${link.serial}: ${why}`);
  }

  /** The terminal's answer to `deleteuser` (in the order the commands were sent). */
  private async onDeleteAnswer(link: Link, msg: Json) {
    const pin = link.removalsAsked?.shift();
    if (!pin) return;
    if (msg.result === false) {
      (link.removalsRefused ??= new Set()).add(pin);
      this.log.warn(`Terminal ${link.serial} refused to remove User ID ${pin}; it is tried again on the next connection`);
      return;
    }
    link.known.delete(pin);
    try {
      await this.finishRemoval(link.dev.organizationId, link.dev.branchId, pin);
    } catch (err) {
      this.log.warn(`Could not record the removal of User ID ${pin}: ${errorText(err)}`);
    }
  }

  /**
   * Reads everything the terminal has stored (its history), once: `getalllog` with stn true, then stn false for each
   * next page until a page comes back empty (the vendor sample's flow). Punches are stored like live ones (duplicates are
   * skipped), so it is harmless to repeat. It runs only while `devices.last_sync_at` is empty and sets it when done.
   */
  private requestHistory(link: Link) {
    if (link.historyAsked || link.dev.lastSyncAt) return;
    link.historyAsked = true;
    link.historyPages = 0;
    link.socket.send(JSON.stringify({ cmd: "getalllog", stn: true }));
    this.log.log(`Asked terminal ${link.serial} for its whole punch history`);
  }

  /** One page of history: stored, and the next page is asked for until an empty page ends it. */
  private async onHistory(link: Link, msg: Json) {
    const name = String(msg.ret);
    const records = Array.isArray(msg.record) ? (msg.record as Json[]) : [];
    if (msg.result !== false && records.length > 0 && (link.historyPages ?? 0) < MAX_HISTORY_PAGES) {
      await this.storeLog(link.ctx, link.dev, link.serial, { record: records });
      link.historyPages = (link.historyPages ?? 0) + 1;
      link.socket.send(JSON.stringify({ cmd: name, stn: false }));
      return;
    }
    // An empty page (or a refusal): the history has been read.
    link.dev.lastSyncAt = new Date();
    this.log.log(`Read the whole punch history of terminal ${link.serial} (${link.historyPages ?? 0} pages)`);
    try {
      await runWithTenant(link.dev.organizationId, () =>
        this.db.update(devices).set({ last_sync_at: link.dev.lastSyncAt }).where(eq(devices.id, link.dev.id))
      );
    } catch (err) {
      this.log.warn(`Could not record that the history of ${link.serial} was read: ${errorText(err)}`);
    }
  }

  /** Asks (one command per reply) for the details of every person on the terminal that has no member yet. */
  private async requestNames(link: Link) {
    try {
      const rows = await runWithTenant(link.dev.organizationId, () =>
        this.db.select({ pin: members.device_pin }).from(members).where(eq(members.organization_id, link.dev.organizationId))
      );
      const owned = new Set(rows.map((r) => r.pin));
      for (const pin of await this.openRemovalPins(link.dev.organizationId, link.dev.branchId)) owned.add(pin);
      let asked = 0;
      for (const pin of link.known) {
        if (owned.has(pin) || Number(pin) === 0 || Number(pin) === UNKNOWN_ID) continue;
        link.socket.send(JSON.stringify({ cmd: "getuserinfo", enrollid: Number(pin), backupnum: link.faces?.has(pin) ? 50 : (link.backupnums.get(pin) ?? 0) }));
        asked += 1;
      }
      if (asked > 0) this.log.log(`Asked terminal ${link.serial} for the names of ${asked} people`);
    } catch (err) {
      this.log.warn(`Could not ask ${link.serial} for names: ${errorText(err)}`);
    }
  }

  /** The link of a terminal that talks in web requests: one per serial, kept while requests keep coming. */
  private httpLink(dev: DeviceRow, serial: string, address: string): Link {
    const ctx: DeviceContext = { deviceId: dev.id, organizationId: dev.organizationId, timezone: dev.timezone, orgStatus: dev.orgStatus, isActive: dev.isActive, syncFromDevice: dev.importUsers };
    const old = this.links.get(serial);
    if (old && old.socket instanceof HttpOutbox) {
      old.dev = dev;
      old.ctx = ctx;
      return old;
    }
    if (old) {
      this.drop(old);
      old.socket.close();
    }
    const link: Link = {
      socket: new HttpOutbox(address),
      serial,
      dev,
      ctx,
      known: new Set(),
      backupnums: new Map(),
      listRead: false,
      listPages: 0,
      pendingUsers: new Map(),
      sentBatches: [],
    };
    this.links.set(serial, link);
    this.live.set(dev.id, dev.organizationId, true);
    this.log.log(`Terminal ${serial} (${dev.name}) is talking in web requests (domain mode) from ${address}`);
    // Learn who is already on the terminal before adding anyone; the command rides on a later reply.
    link.socket.send(JSON.stringify({ cmd: "getuserlist", stn: true }));
    link.listAskedAt = Date.now();
    return link;
  }

  /** Online while requests keep coming; offline HTTP_OFFLINE_MS after the last one. */
  private markSeen(link: Link) {
    const { dev, serial } = link;
    const prev = this.httpSeen.get(serial);
    clearTimeout(prev?.timer);
    const timer = setTimeout(() => {
      this.httpSeen.delete(serial);
      if (this.links.get(serial) === link) this.links.delete(serial);
      this.live.set(dev.id, dev.organizationId, false);
    }, HTTP_OFFLINE_MS);
    timer.unref();
    const now = Date.now();
    const stale = !prev || now - prev.touchedAt >= 20_000;
    this.httpSeen.set(serial, { timer, touchedAt: stale ? now : prev.touchedAt });
    this.live.set(dev.id, dev.organizationId, true);
    if (stale) {
      void runWithTenant(dev.organizationId, () =>
        this.db.update(devices).set({ last_seen_at: new Date(), ...(!prev && { last_sync_error: null }) }).where(eq(devices.id, dev.id))
      ).catch((err) => this.log.warn(`Could not record the heartbeat of ${serial}: ${errorText(err)}`));
    }
  }

  // ---------------------------------------------------------------- users

  private onSendUser(link: Link, msg: Json) {
    const id = msg.enrollid;
    if (id !== undefined && id !== null && Number(id) !== UNKNOWN_ID) {
      const pin = String(id);
      link.known.add(pin);
      const name = typeof msg.name === "string" ? msg.name.trim() : "";
      if (name || !link.pendingUsers.has(pin)) link.pendingUsers.set(pin, name);
      clearTimeout(link.flushTimer);
      link.flushTimer = setTimeout(() => void this.flushUsers(link), USER_FLUSH_MS);
      link.flushTimer.unref();
    }
    link.socket.send(JSON.stringify({ ret: "senduser", result: true, cloudtime: clockIn(link.dev.timezone) }));
  }

  /** People the terminal reported that the app does not know become members (department "Unassigned"). */
  private async flushUsers(link: Link) {
    const removing = await this.openRemovalPins(link.dev.organizationId, link.dev.branchId);
    const users = [...link.pendingUsers].filter(([pin]) => !removing.has(pin)).map(([pin, name]) => ({ pin, name, isDeviceAdmin: false, cardNumber: null }));
    link.pendingUsers.clear();
    if (users.length === 0) return;
    try {
      await runWithTenant(link.dev.organizationId, () =>
        this.sync.importUsers(
          { organizationId: link.dev.organizationId, branchId: link.dev.branchId, ip: link.serial, importUsers: link.dev.importUsers },
          users
        )
      );
    } catch (err) {
      this.log.warn(`Could not import people from ${link.serial}: ${errorText(err)}`);
    }
  }

  private onUserList(link: Link, msg: Json) {
    const records = Array.isArray(msg.record) ? (msg.record as Json[]) : [];
    for (const r of records) {
      if (r.enrollid === undefined || r.enrollid === null) continue;
      const pin = String(r.enrollid);
      link.known.add(pin);
      if (!link.backupnums.has(pin) && r.backupnum !== undefined) link.backupnums.set(pin, Number(r.backupnum) || 0);
      if (Number(r.backupnum) === 50) (link.faces ??= new Set()).add(pin);
    }

    link.listPages += 1;
    // The vendor flow: keep asking (stn false) until a page comes back empty; a page with nothing new ends it too.
    // Large terminals (hundreds of people) come in several pages.
    link.listSeen ??= new Set();
    let added = 0;
    for (const r of records) {
      const key = `${String(r.enrollid)}:${String(r.backupnum)}`;
      if (!link.listSeen.has(key)) {
        link.listSeen.add(key);
        added += 1;
      }
    }
    const more = records.length > 0 && added > 0 && link.listPages < MAX_LIST_PAGES;
    if (more) {
      link.socket.send(JSON.stringify({ cmd: "getuserlist", stn: false }));
      return;
    }
    // Only now is it safe to add people: nobody who is already there is touched.
    link.listRead = msg.result !== false;
    if (link.listRead) void this.pushMissing(link);
    // A terminal in web-request mode never uploads its people by itself, and the list has no names: ask for each stranger.
    // The user list has no names, and a terminal only uploads a person when they are enrolled: ask for each stranger.
    if (link.listRead) void this.requestNames(link);
    if (link.listRead) void this.requestPhotos(link);
    if (link.listRead) this.requestHistory(link);
    if (link.listRead) void this.queueRemovals(link);
    if (link.listRead) void this.gateAccess(link);
  }

  /**
   * "Door access follows the plan" on a Timmy terminal: a member with no right to enter is switched off with
   * `{"cmd":"enableuser","enrollid":N,"enflag":0}` (from the vendor SDK demo) and switched on again (flag 1) when the right returns.
   * Nobody is deleted, so fingerprints and faces stay. Terminal admins are never switched off. The SDK does not
   * document the answer, so it is not waited for; with the company rule off, everyone held back is switched on again.
   */
  private async gateAccess(link: Link) {
    if (link.gating || link.dev.protocol !== "TIMMY_WS") return;
    link.gating = true;
    try {
      const t = { id: link.dev.id, organizationId: link.dev.organizationId, branchId: link.dev.branchId, timezone: link.dev.timezone };
      const plan = await runWithTenant(t.organizationId, () => this.sync.timmyAccessPlan(t));
      const disabled = (link.disabled ??= new Set());
      const numeric = (pin: string) => /^[0-9]+$/.test(pin);
      // Rule off: make sure nobody stays switched off on the terminal, whatever the records say.
      if (!plan.followsPlan && !link.enabledAll) {
        link.enabledAll = true;
        const everyone = [...link.known].filter((pin) => numeric(pin) && Number(pin) !== 0 && Number(pin) !== UNKNOWN_ID);
        for (const pin of everyone) link.socket.send(JSON.stringify({ cmd: "enableuser", enrollid: Number(pin), enflag: 1 }));
        disabled.clear();
        if (everyone.length > 0) this.log.log(`Door access rule is off: switched on all ${everyone.length} people on terminal ${link.serial}`);
      }
      if (plan.followsPlan) link.enabledAll = false;
      const sendBlock = plan.block.filter((m) => numeric(m.pin) && link.known.has(m.pin) && !disabled.has(m.pin));
      const sendUnblock = plan.unblock.filter((m) => numeric(m.pin) && link.known.has(m.pin));
      for (const m of sendBlock) {
        link.socket.send(JSON.stringify({ cmd: "enableuser", enrollid: Number(m.pin), enflag: 0 }));
        disabled.add(m.pin);
      }
      for (const m of sendUnblock) {
        link.socket.send(JSON.stringify({ cmd: "enableuser", enrollid: Number(m.pin), enflag: 1 }));
        disabled.delete(m.pin);
      }
      // People who are not on the terminal (any more) need no command, but the record is brought up to date.
      const blockedIds = plan.block.filter((m) => !numeric(m.pin) || link.known.has(m.pin)).map((m) => m.id);
      const unblockedIds = plan.unblock.filter((m) => !numeric(m.pin) || link.known.has(m.pin)).map((m) => m.id);
      if (blockedIds.length > 0 || unblockedIds.length > 0) {
        await runWithTenant(t.organizationId, () => this.sync.timmyAccessRecord(t, blockedIds, unblockedIds));
      }
      if (sendBlock.length > 0) this.log.log(`Door access: ${sendBlock.length} member(s) switched off on terminal ${link.serial} (no right to enter now)`);
      if (sendUnblock.length > 0) this.log.log(`Door access: ${sendUnblock.length} member(s) switched on again on terminal ${link.serial}`);
    } catch (err) {
      this.log.warn(`Door access on terminal ${link.serial} failed: ${errorText(err)}`);
    } finally {
      link.gating = false;
    }
  }

  /**
   * Opens a door (`{"cmd":"opendoor","doornum":N}`, from the vendor's SDK demo). Needs a live link.
   * The SDK does not document the terminal's answer, so a silent terminal is reported as "sent", not failed.
   */
  async openDoor(serial: string, doorNo: number): Promise<string> {
    const link = this.links.get(serial);
    if (!link) throw new Error("The terminal is not connected to the server right now.");
    const answer = await new Promise<Json | null>((resolve) => {
      const waiters = (link.doorWaiters ??= []);
      const waiter = (a: Json) => {
        clearTimeout(timer);
        resolve(a);
      };
      const timer = setTimeout(() => {
        const i = waiters.indexOf(waiter);
        if (i >= 0) waiters.splice(i, 1);
        resolve(null);
      }, 8_000);
      waiters.push(waiter);
      link.socket.send(JSON.stringify({ cmd: "opendoor", doornum: doorNo }));
    });
    if (answer?.result === false) throw new Error(`The terminal refused to open door ${doorNo} (reason ${String(answer.reason ?? "?")}).`);
    return answer ? `Door ${doorNo} opened.` : `Open-door command sent for door ${doorNo}. The terminal gave no answer.`;
  }

  private onReply(link: Link, msg: Json) {
    if (msg.ret === "enableuser") {
      this.log.log(`Terminal ${link.serial} answered enableuser: ${JSON.stringify(msg).slice(0, 200)}`);
      return;
    }
    if (msg.ret === "opendoor") {
      link.doorWaiters?.shift()?.(msg);
      return;
    }
    if (msg.ret === "setuserinfo") {
      const pin = link.photoSent?.shift();
      if (pin) {
        if (msg.result === false) this.log.warn(`Terminal ${link.serial} refused the face photo of User ID ${pin} (it may be too small, blurry or not a clear front view)`);
        else {
          (link.faces ??= new Set()).add(pin);
          this.log.log(`Face photo of User ID ${pin} accepted by terminal ${link.serial}`);
        }
      }
      return;
    }
    if (msg.ret === "deleteuser") {
      void this.onDeleteAnswer(link, msg);
      return;
    }
    if (msg.ret === "setusername") {
      const batch = link.sentBatches.shift() ?? [];
      // Refused: these people are not on the terminal after all, so the next sync sends them again.
      if (msg.result === false) for (const pin of batch) link.known.delete(pin);
    }
    if (msg.result === false) {
      this.log.warn(`Terminal ${link.serial} refused "${String(msg.ret)}" (reason ${String(msg.reason ?? "?")})`);
    }
  }

  // ---------------------------------------------------------------- adding people (never overwrite, never delete)

  /** "Sync members" for one connected terminal: adds missing people, removes leavers, applies door access. */
  async syncDeviceNow(deviceId: string): Promise<string> {
    const link = [...this.links.values()].find((l) => l.dev.id === deviceId);
    if (!link) return "The terminal is not connected to the server right now.";
    if (!link.listRead) return "The terminal's people list is still being read. Try again in a few seconds.";
    await this.queueRemovals(link);
    await this.pushMissing(link);
    await this.gateAccess(link);
    return "Sent. New members are added to the terminal and door access is brought up to date.";
  }

  private pushOrganization(organizationId: string) {
    for (const link of this.links.values()) {
      if (link.dev.organizationId !== organizationId || !link.listRead) continue;
      void this.queueRemovals(link);
      void this.pushMissing(link);
    }
  }

  /** Active members of the terminal's branch that are not on it yet are added by name. */
  private async pushMissing(link: Link) {
    try {
      const rows = await runWithTenant(link.dev.organizationId, () =>
        this.db
          .select({ pin: members.device_pin, first: members.first_name, last: members.last_name })
          .from(members)
          .where(
            and(
              eq(members.organization_id, link.dev.organizationId),
              eq(members.branch_id, link.dev.branchId),
              eq(members.status, "ACTIVE"),
              sql`${members.device_pin} ~ '^[0-9]{1,9}$'`
            )
          )
      );
      const missing = rows.filter((r) => !link.known.has(r.pin));
      for (let i = 0; i < missing.length; i += PUSH_BATCH) {
        const batch = missing.slice(i, i + PUSH_BATCH);
        link.socket.send(
          JSON.stringify({
            cmd: "setusername",
            count: batch.length,
            record: batch.map((r) => ({ enrollid: Number(r.pin), name: deviceName([r.first, r.last].filter(Boolean).join(" ")) })),
          })
        );
        for (const r of batch) link.known.add(r.pin);
        link.sentBatches.push(batch.map((r) => r.pin));
        this.log.log(`Added ${batch.length} member(s) to terminal ${link.serial}: ${batch.map((r) => r.pin).join(", ")}`);
      }
      await this.pushPhotos(link);
    } catch (err) {
      this.log.warn(`Could not add members to ${link.serial}: ${errorText(err)}`);
    }
  }
}
