import type ZKLib from "node-zklib";
import {
  ENROLL_ID_WIDTH,
  ZK_OPCODE,
  clearDataPayload,
  enrollPayload,
  optionRequest,
  parseFreeSizes,
  parseOptionReply,
  timezonePayload,
  unlockPayload,
  type AccessWindowInput,
  type ZkCounters,
} from "@biometric/shared";
import type { PullTarget } from "../types";
import { withZkConnection } from "./connection";

/**
 * Commands the website sends to a ZKTeco terminal over TCP (port 4370). Opcodes and byte layouts
 * are in `@biometric/shared` (`zk-wire.ts`, from the community protocol notes); this file only
 * sends them and checks the answer. None of it has been tried on our own hardware yet.
 */

const CMD_ACK_OK = 2000;
const CMD_ENABLEDEVICE = 1002;
const CMD_DISABLEDEVICE = 1003;

type Tcp = ZKLib["zklibTcp"];

function tcpOf(zk: ZKLib): Tcp {
  if (zk.connectionType !== "tcp") throw new Error("Could not open a TCP connection to the terminal. Check its IP address, port 4370 and the network.");
  return zk.zklibTcp;
}

/** Sends one command and requires the terminal's "OK". Returns the reply (data starts at byte 8). */
async function sendChecked(tcp: Tcp, command: number, data: Uint8Array | "", refusal: string): Promise<Buffer> {
  const reply = await tcp.executeCmd(command, data === "" ? "" : Buffer.from(data));
  if (reply.length < 2 || reply.readUInt16LE(0) !== CMD_ACK_OK) throw new Error(`The terminal refused: ${refusal}.`);
  return reply;
}

/** Runs `work` with the terminal's screen and fingerprint reader switched off, and always switches them back on. */
async function whileDisabled<T>(tcp: Tcp, work: () => Promise<T>): Promise<T> {
  await tcp.executeCmd(CMD_DISABLEDEVICE, "");
  try {
    return await work();
  } finally {
    await tcp.executeCmd(CMD_ENABLEDEVICE, "").catch(() => undefined);
  }
}

/** Restarts the terminal. It does not answer this command and drops the link, so no answer is waited for. */
export function zkReboot(target: PullTarget): Promise<void> {
  return withZkConnection(target, "Restarting", async (zk) => {
    const tcp = tcpOf(zk);
    await Promise.race([
      tcp.executeCmd(ZK_OPCODE.RESTART, "").catch(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, 3000).unref()),
    ]);
  });
}

export interface ZkInfo {
  serialNumber: string | null;
  version: string | null;
  counters: ZkCounters;
}

/** Reads the serial number, the firmware tag and how many people, fingerprints, faces and logs it holds. */
export function zkReadInfo(target: PullTarget): Promise<ZkInfo> {
  return withZkConnection(target, "Reading the terminal info", async (zk) => {
    const tcp = tcpOf(zk);
    return whileDisabled(tcp, async () => {
      const serial = await tcp.executeCmd(ZK_OPCODE.OPTIONS_RRQ, Buffer.from(optionRequest("~SerialNumber")));
      const serialNumber = serial.readUInt16LE(0) === CMD_ACK_OK ? parseOptionReply("~SerialNumber", serial.subarray(8)) : null;
      const ver = await tcp.executeCmd(ZK_OPCODE.GET_VERSION, "");
      const version = ver.readUInt16LE(0) === CMD_ACK_OK ? ver.subarray(8).toString("ascii").split("\0")[0].trim() || null : null;
      const sizes = await sendChecked(tcp, ZK_OPCODE.GET_FREE_SIZES, "", "reading its counters");
      return { serialNumber, version, counters: parseFreeSizes(sizes.subarray(8)) };
    });
  });
}

/** Opens the door relay for this many seconds. The command carries no door number: the terminal opens its own. */
export function zkUnlock(target: PullTarget, seconds: number): Promise<void> {
  const data = unlockPayload(seconds);
  return withZkConnection(target, "Opening the door", async (zk) => {
    await sendChecked(tcpOf(zk), ZK_OPCODE.UNLOCK, data, "opening the door");
  });
}

export type ZkClearWhat = "ATTENDANCE" | "ALL";

/** Erases the attendance log, or everything the terminal holds (people, fingerprints, faces, logs). Cannot be undone. */
export function zkClear(target: PullTarget, what: ZkClearWhat): Promise<void> {
  return withZkConnection(target, "Clearing the terminal", async (zk) => {
    const tcp = tcpOf(zk);
    await whileDisabled(tcp, async () => {
      if (what === "ATTENDANCE") await sendChecked(tcp, ZK_OPCODE.CLEAR_ATTLOG, "", "clearing the attendance log");
      else await sendChecked(tcp, ZK_OPCODE.CLEAR_DATA, clearDataPayload(), "clearing all data");
      await tcp.executeCmd(ZK_OPCODE.REFRESHDATA, "");
    });
  });
}

/**
 * Puts the terminal in enrolment for one finger of an existing user. The person then places the
 * finger on the terminal. The terminal's User ID field must be 24 wide, as the notes describe.
 */
export function zkStartEnroll(target: PullTarget, pin: string, finger: number): Promise<void> {
  const data = enrollPayload(pin, finger);
  return withZkConnection(target, "Starting enrolment", async (zk) => {
    const tcp = tcpOf(zk);
    const width = await tcp.executeCmd(ZK_OPCODE.OPTIONS_RRQ, Buffer.from(optionRequest("~PIN2Width")));
    const value = width.readUInt16LE(0) === CMD_ACK_OK ? parseOptionReply("~PIN2Width", width.subarray(8)) : null;
    if (value !== null && Number(value) !== ENROLL_ID_WIDTH) {
      throw new Error(`This terminal's User ID field is ${value} wide; remote enrolment supports ${ENROLL_ID_WIDTH}.`);
    }
    await tcp.executeCmd(ZK_OPCODE.CANCELCAPTURE, "");
    await sendChecked(tcp, ZK_OPCODE.STARTENROLL, data, "starting enrolment");
  });
}

export interface ZkRawResult {
  /** The reply code: 2000 is OK, 2001 is an error. */
  code: number;
  /** The data of the reply, in hex (at most 256 bytes). */
  dataHex: string;
}

/** Sends any command number with hex data and returns what came back. Only for people who know the protocol. */
export function zkRawCommand(target: PullTarget, opcode: number, dataHex: string): Promise<ZkRawResult> {
  if (!Number.isInteger(opcode) || opcode < 1 || opcode > 65535) throw new RangeError("The command number is 1 to 65535.");
  if (!/^([0-9a-fA-F]{2})*$/.test(dataHex) || dataHex.length > 2048) throw new RangeError("The data must be hex bytes, up to 1024 bytes.");
  const data = Buffer.from(dataHex, "hex");
  return withZkConnection(target, "Sending the command", async (zk) => {
    const reply = await tcpOf(zk).executeCmd(opcode, data);
    return { code: reply.length >= 2 ? reply.readUInt16LE(0) : -1, dataHex: reply.subarray(8, 8 + 256).toString("hex") };
  });
}

export interface ZkTimezoneToWrite {
  slot: number;
  windows: readonly AccessWindowInput[];
}

/** Writes access time zones into their slots on the terminal. Returns the slots written. */
export function zkWriteTimezones(target: PullTarget, zones: readonly ZkTimezoneToWrite[]): Promise<number[]> {
  const payloads = zones.map((z) => ({ slot: z.slot, data: timezonePayload(z.slot, z.windows) }));
  return withZkConnection(target, "Sending access hours", async (zk) => {
    const tcp = tcpOf(zk);
    const written: number[] = [];
    for (const p of payloads) {
      await sendChecked(tcp, ZK_OPCODE.TZ_WRQ, p.data, `access hours slot ${p.slot}`);
      written.push(p.slot);
    }
    if (written.length > 0) await tcp.executeCmd(ZK_OPCODE.REFRESHDATA, "");
    return written;
  });
}
