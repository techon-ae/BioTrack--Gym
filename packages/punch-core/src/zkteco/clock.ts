import type { PullTarget } from "../types";
import { decodeZkTime } from "./attendance";
import { withZkConnection } from "./connection";

const CMD_GET_TIME = 201;
const CMD_SET_TIME = 202;
const CMD_ACK_OK = 2000;

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** The time on a wall clock in `timeZone` at this moment. */
export function wallClockIn(timeZone: string, at: Date = new Date()): WallClock {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(at)
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, Number(p.value)])
  );
  return parts as unknown as WallClock;
}

/** The terminal's packed time format (inverse of `decodeZkTime`). */
export function encodeZkTime(t: WallClock): number {
  return ((t.year % 100) * 12 * 31 + (t.month - 1) * 31 + (t.day - 1)) * 86400 + (t.hour * 60 + t.minute) * 60 + t.second;
}

/** Seconds as if both were UTC, so a wall-clock string and a WallClock can be subtracted. */
const asSeconds = (t: WallClock) => Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second) / 1000;
const parseDeviceTime = (text: string): WallClock => {
  const [date, time] = text.split(" ");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute, second] = time.split(":").map(Number);
  return { year, month, day, hour, minute, second };
};

export interface ZkClockResult {
  /** The terminal's time before, as "YYYY-MM-DD HH:mm:ss". */
  before: string;
  /** True when the terminal was off by more than the tolerance and was set. */
  changed: boolean;
}

/**
 * Keeps a terminal's clock on the branch's local time. Terminals that lose power often fall
 * back to the year 2000, and then every punch gets a useless date. Only sets the clock when
 * it is off by more than `toleranceSeconds`, so a healthy terminal is never touched.
 */
export function syncZkClock(target: PullTarget, timeZone: string, toleranceSeconds = 120): Promise<ZkClockResult> {
  return withZkConnection(target, "Checking the clock", async (zk) => {
    if (zk.connectionType !== "tcp") throw new Error("Setting the clock needs a TCP connection to the terminal.");
    const tcp = zk.zklibTcp;
    const reply = await tcp.executeCmd(CMD_GET_TIME, "");
    const before = decodeZkTime(reply.readUInt32LE(8));
    const now = wallClockIn(timeZone);
    if (Math.abs(asSeconds(parseDeviceTime(before)) - asSeconds(now)) <= toleranceSeconds) return { before, changed: false };

    const packed = Buffer.alloc(4);
    packed.writeUInt32LE(encodeZkTime(wallClockIn(timeZone)), 0);
    const ack = await tcp.executeCmd(CMD_SET_TIME, packed);
    if (ack.readUInt16LE(0) !== CMD_ACK_OK) throw new Error("The terminal refused the new time.");
    return { before, changed: true };
  });
}
