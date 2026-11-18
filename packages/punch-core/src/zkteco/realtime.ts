import ZKLib from "node-zklib";
import { createTCPHeader } from "node-zklib/utils";
import type { DevicePunch, PullTarget } from "../types";
import { punchStateOf, verifyModeOf } from "./attendance";
import { withTimeout } from "./connection";

/**
 * Live punches: the terminal keeps one TCP connection to us and sends every punch the moment
 * it happens (event type EF_ATTLOG). Wire format, as captured from a real face terminal:
 *   frame   = 50 50 82 7d | uint32 payload length | payload
 *   payload = uint16 command (500) | uint16 checksum | uint16 session | uint16 reply id | data
 *   data    = char[24] user id | uint8 verify type | uint8 state | 6 bytes yy mm dd hh mm ss | padding
 * Frames can arrive split or glued together, so the stream is cut into frames first.
 */

const FRAME_MAGIC = Buffer.from([0x50, 0x50, 0x82, 0x7d]);
const FRAME_HEADER = 8;
const PAYLOAD_HEADER = 8;
const EVENT_DATA_MIN = 32;

const CMD_REG_EVENT = 500;
const CMD_GET_TIME = 201;
const CMD_EXIT = 1001;
const CMD_ENABLEDEVICE = 1002;
const CMD_CANCELCAPTURE = 57;
const CMD_STARTVERIFY = 60;
const EF_ATTLOG = 1;

const KEEPALIVE_MS = 25_000;
/** No bytes at all (not even the answer to a keepalive) for this long means the link is dead. */
const SILENCE_LIMIT_MS = 75_000;

const pad = (n: number) => String(n).padStart(2, "0");

function decodeEvent(data: Buffer): DevicePunch | null {
  if (data.length < EVENT_DATA_MIN) return null;
  const pin = data.subarray(0, 24).toString("ascii").split("\0")[0].trim();
  const [yy, mm, dd, hh, mi, ss] = data.subarray(26, 32);
  if (!pin || mm < 1 || mm > 12 || dd < 1 || dd > 31 || hh > 23 || mi > 59 || ss > 59) return null;
  const time = `20${pad(yy)}-${pad(mm)}-${pad(dd)} ${pad(hh)}:${pad(mi)}:${pad(ss)}`;
  const verifyCode = data[24];
  const stateCode = data[25];
  return {
    pin,
    time,
    state: punchStateOf(stateCode),
    verifyMode: verifyModeOf(verifyCode),
    raw: { pin, time, verifyCode, stateCode, via: "live" },
  };
}

/** Cuts a byte stream into frames; returns the punches found and the bytes still waiting for more. */
export function decodeRealtimeFrames(stream: Buffer): { punches: DevicePunch[]; rest: Buffer } {
  const punches: DevicePunch[] = [];
  let buf = stream;
  for (;;) {
    const start = buf.indexOf(FRAME_MAGIC);
    if (start < 0) return { punches, rest: buf.subarray(Math.max(0, buf.length - (FRAME_MAGIC.length - 1))) };
    if (buf.length < start + FRAME_HEADER) return { punches, rest: buf.subarray(start) };
    const length = buf.readUInt32LE(start + 4);
    const end = start + FRAME_HEADER + length;
    if (buf.length < end) return { punches, rest: buf.subarray(start) };

    const payload = buf.subarray(start + FRAME_HEADER, end);
    if (payload.length >= PAYLOAD_HEADER && payload.readUInt16LE(0) === CMD_REG_EVENT) {
      const punch = decodeEvent(payload.subarray(PAYLOAD_HEADER));
      if (punch) punches.push(punch);
    }
    buf = buf.subarray(end);
  }
}

export interface ZkRealtimeHandlers {
  onPunch(punch: DevicePunch): void;
  /** The link ended (device off, network drop, silence). Called once; reconnect if still wanted. */
  onClose(reason: string): void;
}

export interface ZkRealtimeLink {
  close(): void;
}

/** Connects to a terminal and calls `onPunch` for every punch as it happens. */
export async function openZkRealtime(
  { ip, port }: PullTarget,
  handlers: ZkRealtimeHandlers,
  timeoutMs = 15_000
): Promise<ZkRealtimeLink> {
  const zk = new ZKLib(ip, port, timeoutMs, 4000);
  try {
    await withTimeout(zk.createSocket(), timeoutMs, `Connecting to ${ip}:${port}`);
    if (zk.connectionType !== "tcp" || !zk.zklibTcp.socket) throw new Error("Live punches need a TCP connection to the terminal.");
    const setup = zk.zklibTcp;
    // The terminal only streams events to a session that is "enabled for verification".
    await withTimeout(setup.executeCmd(CMD_CANCELCAPTURE, ""), timeoutMs, "Preparing live punches");
    await withTimeout(setup.executeCmd(CMD_STARTVERIFY, ""), timeoutMs, "Preparing live punches");
    await withTimeout(setup.executeCmd(CMD_ENABLEDEVICE, ""), timeoutMs, "Preparing live punches");
  } catch (err) {
    await zk.disconnect().catch(() => undefined);
    throw new Error(`${ip}:${port} - ${err instanceof Error ? err.message : "could not start live punches"}`);
  }

  const tcp = zk.zklibTcp;
  const socket = tcp.socket!;
  // From here on this code reads every byte: the library must not take events for replies.
  socket.removeAllListeners("data");
  socket.setTimeout(0);

  let pending: Buffer = Buffer.alloc(0);
  let lastReceived = Date.now();
  let closed = false;
  // Assigned after the socket handlers below (finish() reads it), so it cannot be a const.
  // eslint-disable-next-line prefer-const
  let keepAlive: NodeJS.Timeout | undefined;

  const send = (command: number, data: Buffer | string) => {
    tcp.replyId += 1;
    socket.write(createTCPHeader(command, tcp.sessionId, tcp.replyId, data));
  };

  const finish = (reason: string, notify: boolean) => {
    if (closed) return;
    closed = true;
    clearInterval(keepAlive);
    socket.destroy();
    if (notify) handlers.onClose(reason);
  };

  socket.on("data", (chunk: Buffer) => {
    lastReceived = Date.now();
    const { punches, rest } = decodeRealtimeFrames(Buffer.concat([pending, chunk]));
    pending = rest;
    for (const punch of punches) {
      try {
        handlers.onPunch(punch);
      } catch {
        // One bad punch must not stop the stream; the periodic pull picks it up again.
      }
    }
  });
  socket.on("error", (err) => finish(err.message, true));
  socket.on("close", () => finish("connection closed", true));

  send(CMD_REG_EVENT, Buffer.from([EF_ATTLOG, 0, 0, 0]));
  keepAlive = setInterval(() => {
    if (Date.now() - lastReceived > SILENCE_LIMIT_MS) return finish("no answer from the terminal", true);
    send(CMD_GET_TIME, "");
  }, KEEPALIVE_MS);
  keepAlive.unref();

  return {
    close: () => {
      if (closed) return;
      try {
        send(CMD_EXIT, "");
      } catch {
        // already gone
      }
      finish("closed", false);
    },
  };
}
