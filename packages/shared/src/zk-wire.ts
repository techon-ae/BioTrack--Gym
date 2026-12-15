/**
 * Byte layouts for ZKTeco terminal commands over TCP (port 4370), as pure functions on
 * `Uint8Array`. The layouts follow the community protocol notes (github.com/adrobinoga/zk-protocol),
 * which the author extracted from one terminal (an F19). Confirm them on your own terminal model
 * before relying on them. Sending the packets is in `@biometric/punch-core`.
 */
import type { AccessWindowInput } from "./access-control.ts";

/** Terminal command numbers used by the website (all but the last four are listed in node-zklib's constants). */
export const ZK_OPCODE = {
  USER_WRQ: 8,
  OPTIONS_RRQ: 11,
  OPTIONS_WRQ: 12,
  CLEAR_DATA: 14,
  CLEAR_ATTLOG: 15,
  TZ_WRQ: 28,
  UNLOCK: 31,
  GET_FREE_SIZES: 50,
  STARTENROLL: 61,
  CANCELCAPTURE: 62,
  RESTART: 1004,
  REFRESHDATA: 1013,
  REFRESHOPTION: 1014,
  GET_VERSION: 1100,
} as const;

/** What `CMD_CLEAR_DATA` can erase: one data type, or everything when no type is sent. */
export const ZK_CLEAR_TYPE = { ATTENDANCE: 1, FINGERPRINTS: 2, OPERATIONS: 4, USERS: 5 } as const;

const u32 = (n: number): number[] => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];

/** `CMD_UNLOCK`: keeps the door open for this many seconds (4 bytes, little endian). */
export function unlockPayload(seconds: number): Uint8Array {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 255) throw new RangeError("The open time is 1 to 255 seconds.");
  return Uint8Array.from(u32(seconds));
}

/** `CMD_CLEAR_DATA` data: one byte for the type; no byte at all erases everything. */
export function clearDataPayload(type?: number): Uint8Array {
  return type === undefined ? new Uint8Array(0) : Uint8Array.from([type]);
}

/** `CMD_OPTIONS_RRQ` request: the option name and a zero byte. */
export function optionRequest(name: string): Uint8Array {
  return Uint8Array.from([...new TextEncoder().encode(name), 0]);
}

/** `CMD_OPTIONS_WRQ` request: `name=value` and a zero byte. */
export function optionWrite(name: string, value: string): Uint8Array {
  return Uint8Array.from([...new TextEncoder().encode(`${name}=${value}`), 0]);
}

/** The reply of `CMD_OPTIONS_RRQ`: `name=value\0` gives the value; null when it is not in that form. */
export function parseOptionReply(name: string, reply: Uint8Array): string | null {
  const text = new TextDecoder().decode(reply).split("\0")[0];
  return text.startsWith(`${name}=`) ? text.slice(name.length + 1) : null;
}

/** Width of the user-id field in `CMD_STARTENROLL`, as the notes describe the 26-byte layout. */
export const ENROLL_ID_WIDTH = 24;

/** `CMD_STARTENROLL`: user id (zero padded), then the finger index (0 to 9), then the "valid" flag. */
export function enrollPayload(pin: string, finger: number): Uint8Array {
  if (!/^[A-Za-z0-9]{1,20}$/.test(pin)) throw new RangeError("The User ID must be letters and digits, up to 20 characters.");
  if (!Number.isInteger(finger) || finger < 0 || finger > 9) throw new RangeError("The finger is 0 to 9.");
  const out = new Uint8Array(ENROLL_ID_WIDTH + 2);
  out.set(new TextEncoder().encode(pin), 0);
  out[ENROLL_ID_WIDTH] = finger;
  out[ENROLL_ID_WIDTH + 1] = 1;
  return out;
}

/**
 * `CMD_TZ_WRQ`: the slot (4 bytes) and seven day entries Sunday to Saturday, each
 * start hour, start minute, end hour, end minute. A day with no window gets a start after its end,
 * which the notes give as the way to keep a whole day closed.
 */
export function timezonePayload(slot: number, windows: readonly AccessWindowInput[]): Uint8Array {
  if (!Number.isInteger(slot) || slot < 2 || slot > 50) throw new RangeError("The time zone slot is 2 to 50.");
  const out = new Uint8Array(4 + 7 * 4);
  out.set(u32(slot), 0);
  for (let day = 0; day < 7; day++) {
    const w = windows.find((x) => x.day === day);
    const [fh, fm, th, tm] = w ? [...w.from.split(":"), ...w.to.split(":")].map(Number) : [23, 59, 0, 0];
    out.set([fh, fm, th, tm], 4 + day * 4);
  }
  return out;
}

// ── The 72-byte user record: access fields ─────────────────────────────

const USER_RECORD_SIZE = 72;
const PERMISSION_AT = 2;
const TZ_FLAG_AT = 40;
const TZ_SLOTS_AT = 42;

export interface ZkUserAccess {
  /** True switches the person off on the terminal (their fingerprints and faces stay). */
  disabled: boolean;
  /** Hour slots (at most 3); empty = no extra limit. */
  timezoneSlots: readonly number[];
}

/**
 * Puts the access fields in a 72-byte user record: bit 0 of the permission byte is "disabled"
 * (the other bits are the admin level and stay as they are), and the user time zone flag and
 * slots (2 bytes each) follow the notes. Returns a new record.
 */
export function withUserAccess(record: Uint8Array, access: ZkUserAccess): Uint8Array {
  if (record.length !== USER_RECORD_SIZE) throw new RangeError(`A user record is ${USER_RECORD_SIZE} bytes.`);
  if (access.timezoneSlots.length > 3) throw new RangeError("A person can have at most 3 time zones.");
  const out = Uint8Array.from(record);
  out[PERMISSION_AT] = access.disabled ? out[PERMISSION_AT] | 1 : out[PERMISSION_AT] & ~1;
  const view = new DataView(out.buffer);
  view.setUint16(TZ_FLAG_AT, access.timezoneSlots.length > 0 ? 1 : 0, true);
  for (let i = 0; i < 3; i++) view.setUint16(TZ_SLOTS_AT + i * 2, access.timezoneSlots[i] ?? 0, true);
  return out;
}

/** The access fields as the terminal holds them, to tell whether a rewrite is needed. */
export function readUserAccess(record: Uint8Array): ZkUserAccess {
  if (record.length !== USER_RECORD_SIZE) throw new RangeError(`A user record is ${USER_RECORD_SIZE} bytes.`);
  const view = new DataView(record.buffer, record.byteOffset, record.byteLength);
  const flag = view.getUint16(TZ_FLAG_AT, true);
  const slots = [0, 1, 2].map((i) => view.getUint16(TZ_SLOTS_AT + i * 2, true)).filter((n) => n > 0);
  return { disabled: (record[PERMISSION_AT] & 1) === 1, timezoneSlots: flag ? slots : [] };
}

/** The reply of `CMD_GET_FREE_SIZES` (92 bytes, 4-byte little-endian counters at these offsets). */
export interface ZkCounters {
  users: number;
  fingerprints: number;
  attendance: number;
  operations: number;
  faces: number;
  userCapacity: number;
  fingerprintCapacity: number;
  attendanceCapacity: number;
  faceCapacity: number;
}

export function parseFreeSizes(reply: Uint8Array): ZkCounters {
  if (reply.length < 92) throw new RangeError("The terminal's size reply is too short.");
  const v = new DataView(reply.buffer, reply.byteOffset, reply.byteLength);
  const at = (o: number) => v.getUint32(o, true);
  return {
    users: at(16),
    fingerprints: at(24),
    attendance: at(32),
    operations: at(40),
    faces: at(80),
    userCapacity: at(60),
    fingerprintCapacity: at(56),
    attendanceCapacity: at(64),
    faceCapacity: at(88),
  };
}
