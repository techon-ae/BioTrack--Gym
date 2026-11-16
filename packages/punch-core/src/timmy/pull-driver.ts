import type { DevicePunch, PullDriver, PullTarget } from "../types";
import { timmyVerifyMode } from "./verify";

/** How long one request to the device may take. */
const REQUEST_TIMEOUT_MS = 20_000;
/** After the first full read, only the newest this many records are re-read on each pull. */
const RECENT_RECORDS = 1000;
/** Safety stop so a device that never ends its pages cannot loop forever. */
const MAX_PAGES = 2000;

interface TimmyRecord {
  enrollid?: number | string;
  time?: string;
  mode?: number;
  inout?: number;
  event?: number;
  name?: string;
  note?: unknown;
}

interface TimmyLogReply {
  result?: boolean;
  msg?: string;
  reason?: number;
  count?: number;
  from?: number;
  to?: number;
  record?: TimmyRecord[];
}

/**
 * The AI Biometric Device Management System of Timmy (Shenzhen) terminals. Each device has a small web
 * server whose `POST /api` takes a JSON command (the same call its own web page makes), with the web
 * admin password in the body.
 *
 * READ ONLY: the only command this driver ever sends is `getlog`. It never sends anything that
 * deletes, cleans, initialises, reboots or writes to the device.
 */
export class TimmyHttpPullDriver implements PullDriver {
  readonly protocol = "TIMMY_HTTP";

  async fetch(target: PullTarget): Promise<DevicePunch[]> {
    if (!target.password) throw new Error("This device needs its web admin password (edit the device and enter it).");
    const punches: DevicePunch[] = [];
    let index = 0;
    let firstPage = true;

    for (let page = 0; page < MAX_PAGES; page++) {
      const reply = await this.getLog(target, index);
      for (const r of reply.record ?? []) {
        if (r.enrollid === undefined || r.enrollid === null || !r.time) continue;
        // ID 0 is a door event with no person (for example the exit button opening the door), and 99999999 an unknown face: not punches.
        if (Number(r.enrollid) === 0 || Number(r.enrollid) === 99999999) continue;
        punches.push({ pin: String(r.enrollid), time: r.time.slice(0, 19), verifyMode: timmyVerifyMode(r.mode), raw: r });
      }

      const count = reply.count ?? 0;
      const to = reply.to ?? -1;
      if (!(count > to + 1) || (reply.record ?? []).length === 0) break; // last page
      index = to + 1;
      // Pulled before: skip the old part, only the newest records are needed (duplicates are skipped anyway).
      if (firstPage && target.since) index = Math.max(index, count - RECENT_RECORDS);
      firstPage = false;
    }
    return punches;
  }

  /** The one and only command sent to the device. */
  private async getLog(target: PullTarget, index: number): Promise<TimmyLogReply> {
    let res: Response;
    try {
      res = await fetch(`http://${target.ip}:${target.port}/api`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: target.password, cmd: "getlog", index }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new Error(`Cannot reach the device at ${target.ip}:${target.port} (${err instanceof Error ? err.message : String(err)})`);
    }
    if (!res.ok) throw new Error(`The device answered HTTP ${res.status}.`);
    const reply = (await res.json()) as TimmyLogReply;
    if (reply.result === false) {
      throw new Error(`The device refused the request${reply.msg ? `: ${reply.msg}` : ""}. Check the web admin password.`);
    }
    return reply;
  }
}
