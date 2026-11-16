import type { PullTarget } from "../types";
import type { ZkDeviceUser } from "../zkteco/users";

const REQUEST_TIMEOUT_MS = 20_000;
const MAX_PAGES = 500;

interface TimmyUserRecord {
  id?: number | string;
  enrollid?: number | string;
  name?: string;
  card?: number | string;
}

interface TimmyUserReply {
  result?: boolean;
  msg?: string;
  count?: number;
  to?: number;
  record?: TimmyUserRecord[];
}

async function call(target: PullTarget, stn: number): Promise<TimmyUserReply> {
  let res: Response;
  try {
    res = await fetch(`http://${target.ip}:${target.port}/api`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // READ ONLY: the one command used here is `getuserlist` (what the device's own Users page sends).
      body: JSON.stringify({ password: target.password, cmd: "getuserlist", stn }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw new Error(`Cannot reach the device at ${target.ip}:${target.port} (${err instanceof Error ? err.message : String(err)})`);
  }
  if (!res.ok) throw new Error(`The device answered HTTP ${res.status}.`);
  const reply = (await res.json()) as TimmyUserReply;
  if (reply.result === false) {
    throw new Error(`The device refused the request${reply.msg ? `: ${reply.msg}` : ""}. Check the web admin password.`);
  }
  return reply;
}

/**
 * The people stored on a Timmy terminal. Read only. The first request (stn 1) starts the list, the
 * following ones (stn 0) continue it, exactly as the device's own web page does.
 */
export async function readTimmyUsers(target: PullTarget): Promise<ZkDeviceUser[]> {
  if (!target.password) throw new Error("This device needs its web admin password.");
  const users: ZkDeviceUser[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const reply = await call(target, page === 0 ? 1 : 0);
    const records = reply.record ?? [];
    for (const r of records) {
      const id = r.id ?? r.enrollid;
      if (id === undefined || id === null || id === "") continue;
      const card = Number(r.card);
      users.push({
        pin: String(id),
        name: (r.name ?? "").trim(),
        // Whether a device account may open the menu is not read: imported people are normal users.
        isDeviceAdmin: false,
        cardNumber: Number.isFinite(card) && card > 0 ? card : null,
      });
    }
    const count = reply.count ?? 0;
    if (records.length === 0 || !(count > 0 && reply.to !== undefined && reply.to < count)) break;
  }
  return users;
}
