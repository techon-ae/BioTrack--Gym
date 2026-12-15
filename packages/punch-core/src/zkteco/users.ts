import { REQUEST_DATA } from "node-zklib/constants";
import { readUserAccess, withUserAccess, type ZkUserAccess } from "@biometric/shared";
import type { PullTarget } from "../types";
import { withZkConnection } from "./connection";

/** One person enrolled on a ZKTeco terminal. The device password is never read out. */
export interface ZkDeviceUser {
  pin: string;
  name: string;
  isDeviceAdmin: boolean;
  cardNumber: number | null;
}

/** A person to put on the terminal. */
export interface ZkUserToWrite {
  pin: string;
  name: string;
  /** Card the terminal should read for this person. */
  cardNumber?: number | null;
  /** True = may open the terminal menu (privilege 14); default is a normal user. */
  isAdmin?: boolean;
  /** Door access from the member's plan: switched off, and which hours. Left out = not touched. */
  access?: ZkUserAccess;
  /** The company rule is off: a person an earlier sync switched off is switched on again (their hours are kept). */
  restoreAccess?: boolean;
}

/** ZKTeco privilege byte: 0 = normal user, 14 = super admin (other values are admin levels). */
const NORMAL_USER_ROLE = 0;
const ADMIN_ROLE = 14;

/** Reads the user list stored on the terminal (enrolled PINs and names). */
export function readZkUsers(target: PullTarget): Promise<ZkDeviceUser[]> {
  return withZkConnection(target, "Reading users", async (zk) => {
    const { data } = await zk.getUsers();
    return (data ?? [])
      .map((u) => ({
        pin: String(u.userId ?? "").trim(),
        name: String(u.name ?? "").trim(),
        // Bit 0 of the privilege byte means "switched off", not admin.
        isDeviceAdmin: (u.role & ~1) !== NORMAL_USER_ROLE,
        cardNumber: u.cardno ? u.cardno : null,
      }))
      .filter((u) => u.pin.length > 0);
  });
}

// ---- Writing users ---------------------------------------------------------------------
// node-zklib has no "set user", so the command is sent here. Terminals of the SpeedFace /
// ZAM180 family store users in 72-byte records (layout as in the open-source pyzk library):
//   0 uint16 uid (the terminal's own slot number) | 2 uint8 privilege | 3 char[8] password
//   11 char[24] name | 35 uint32 card | 39..47 flags | 48 char[24] user id (the PIN)

const CMD_USER_WRQ = 8;
const CMD_REFRESHDATA = 1013;
const CMD_ACK_OK = 2000;

const USER_RECORD_SIZE = 72;
const NAME_AT = 11;
const NAME_LEN = 24;
const CARD_AT = 35;
const FLAGS_AT = 39;
const FLAGS_END = 48;
const PIN_AT = 48;
const PIN_LEN = 24;
const MAX_UID = 65535;

/** Builds one 72-byte user record. `flagsFrom` is an existing record, so new users get the same flags. */
export function encodeZkUser(uid: number, user: ZkUserToWrite, flagsFrom?: Buffer): Buffer {
  const record = Buffer.alloc(USER_RECORD_SIZE);
  record.writeUInt16LE(uid, 0);
  record[2] = user.isAdmin ? ADMIN_ROLE : NORMAL_USER_ROLE;
  record.write(user.name, NAME_AT, NAME_LEN - 1, "utf8");
  if (flagsFrom && flagsFrom.length === USER_RECORD_SIZE) flagsFrom.copy(record, FLAGS_AT, FLAGS_AT, FLAGS_END);
  if (user.cardNumber) record.writeUInt32LE(user.cardNumber, CARD_AT);
  record.write(user.pin, PIN_AT, PIN_LEN - 1, "ascii");
  return user.access ? Buffer.from(withUserAccess(record, user.access)) : record;
}

const sameAccess = (a: ZkUserAccess, b: ZkUserAccess) =>
  a.disabled === b.disabled && a.timezoneSlots.length === b.timezoneSlots.length && a.timezoneSlots.every((s, i) => s === b.timezoneSlots[i]);

interface RawUsers {
  records: Buffer[];
}

/** The terminal's user table as raw records, or a clear error when it uses another record size. */
function splitRawUsers(reply: Buffer, userCount: number): RawUsers {
  if (userCount === 0) return { records: [] };
  const total = reply.readUInt32LE(0);
  const size = total / userCount;
  if (size !== USER_RECORD_SIZE) {
    throw new Error(`This terminal stores users in ${size}-byte records, which the software cannot write yet.`);
  }
  const body = reply.subarray(4, 4 + total);
  const records: Buffer[] = [];
  for (let offset = 0; offset + size <= body.length; offset += size) records.push(body.subarray(offset, offset + size));
  return { records };
}

const pinOf = (record: Buffer) => record.subarray(PIN_AT, PIN_AT + PIN_LEN).toString("ascii").split("\0")[0].trim();

export interface ZkWriteResult {
  added: string[];
  /** People already on the terminal whose name, card or privilege was changed to match. */
  updated: string[];
  failed: { pin: string; reason: string }[];
}

const nameOf = (record: Buffer) => record.subarray(NAME_AT, NAME_AT + NAME_LEN).toString("utf8").split("\0")[0].trim();

/**
 * The record of a person already on the terminal, with the name, card and privilege of `user`
 * put in; every other byte (uid, password, flags) stays as the terminal has it. Null when nothing
 * would change. A blank `name` or a missing card never clears what the terminal holds.
 */
export function patchZkUser(current: Buffer, user: ZkUserToWrite): Buffer | null {
  const next = Buffer.from(current);
  if (user.name && nameOf(current) !== user.name) {
    next.fill(0, NAME_AT, NAME_AT + NAME_LEN);
    next.write(user.name, NAME_AT, NAME_LEN - 1, "utf8");
  }
  if (user.cardNumber && current.readUInt32LE(CARD_AT) !== user.cardNumber) next.writeUInt32LE(user.cardNumber, CARD_AT);
  // Any non-zero privilege already lets the person into the menu: only a change of kind is written.
  if (user.isAdmin !== undefined && ((current[2] & ~1) !== NORMAL_USER_ROLE) !== user.isAdmin) {
    // Keep bit 0 ("switched off"): only the admin level changes here.
    next[2] = (user.isAdmin ? ADMIN_ROLE : NORMAL_USER_ROLE) | (current[2] & 1);
  }
  if (user.access && !sameAccess(user.access, readUserAccess(current))) {
    next.set(withUserAccess(next, user.access));
  } else if (user.restoreAccess) {
    const held = readUserAccess(current);
    if (held.disabled) next.set(withUserAccess(next, { disabled: false, timezoneSlots: held.timezoneSlots }));
  }
  return next.equals(current) ? null : next;
}

const CMD_DELETE_USER = 18;

export interface ZkRemoveResult {
  removed: string[];
  /** PINs that were not on the terminal (nothing to do). */
  missing: string[];
}

/**
 * Takes people off the terminal by PIN, with their fingerprints and faces (the terminal removes
 * those with the user). PINs that are not there are reported, not treated as errors.
 */
export function removeZkUsers(target: PullTarget, pins: string[]): Promise<ZkRemoveResult> {
  return withZkConnection(target, "Removing users", async (zk) => {
    const result: ZkRemoveResult = { removed: [], missing: [] };
    if (pins.length === 0) return result;
    if (zk.connectionType !== "tcp") throw new Error("Removing users needs a TCP connection to the terminal.");

    const tcp = zk.zklibTcp;
    const { userCounts } = await tcp.getInfo();
    await tcp.freeData();
    const { records } = splitRawUsers(userCounts > 0 ? (await tcp.readWithBuffer(REQUEST_DATA.GET_USERS)).data : Buffer.alloc(4), userCounts);
    await tcp.freeData().catch(() => undefined);
    const uidOf = new Map(records.map((r) => [pinOf(r), r.readUInt16LE(0)]));

    for (const pin of pins) {
      const uid = uidOf.get(pin);
      if (uid === undefined) {
        result.missing.push(pin);
        continue;
      }
      const data = Buffer.alloc(2);
      data.writeUInt16LE(uid, 0);
      const reply = await tcp.executeCmd(CMD_DELETE_USER, data);
      if (reply.length >= 2 && reply.readUInt16LE(0) === CMD_ACK_OK) result.removed.push(pin);
      else throw new Error(`The terminal refused to remove User ID ${pin}.`);
    }
    if (result.removed.length > 0) await tcp.executeCmd(CMD_REFRESHDATA, "");
    return result;
  });
}

/**
 * Makes the terminal match the given people: new ones are added, ones already there get their
 * name, card and privilege brought up to date (fingerprints and faces are stored apart from the
 * record and are not touched). Running it again changes nothing. Needs a TCP connection.
 */
export function writeZkUsers(target: PullTarget, users: ZkUserToWrite[]): Promise<ZkWriteResult> {
  return withZkConnection(target, "Writing users", async (zk) => {
    const result: ZkWriteResult = { added: [], updated: [], failed: [] };
    if (users.length === 0) return result;
    if (zk.connectionType !== "tcp") throw new Error("Writing users needs a TCP connection to the terminal.");

    const tcp = zk.zklibTcp;
    const { userCounts } = await tcp.getInfo();
    await tcp.freeData();
    const { records } = splitRawUsers(userCounts > 0 ? (await tcp.readWithBuffer(REQUEST_DATA.GET_USERS)).data : Buffer.alloc(4), userCounts);
    await tcp.freeData().catch(() => undefined);

    const byPin = new Map(records.map((r) => [pinOf(r), r]));
    const taken = new Set(byPin.keys());
    const flagsFrom = records.find((r) => r[2] === NORMAL_USER_ROLE) ?? records[0];
    let nextUid = records.reduce((max, r) => Math.max(max, r.readUInt16LE(0)), 0);

    for (const user of users) {
      const existing = byPin.get(user.pin);
      if (existing) {
        const patched = patchZkUser(existing, user);
        if (!patched) continue;
        const reply = await tcp.executeCmd(CMD_USER_WRQ, patched);
        if (reply.length >= 2 && reply.readUInt16LE(0) === CMD_ACK_OK) result.updated.push(user.pin);
        else result.failed.push({ pin: user.pin, reason: "The terminal refused the change." });
        continue;
      }
      if (nextUid >= MAX_UID) {
        result.failed.push({ pin: user.pin, reason: "The terminal has no free user slot." });
        continue;
      }
      nextUid += 1;
      const reply = await tcp.executeCmd(CMD_USER_WRQ, encodeZkUser(nextUid, user, flagsFrom));
      if (reply.length >= 2 && reply.readUInt16LE(0) === CMD_ACK_OK) {
        result.added.push(user.pin);
        taken.add(user.pin);
      } else {
        result.failed.push({ pin: user.pin, reason: "The terminal refused the user." });
      }
    }
    if (result.added.length > 0 || result.updated.length > 0) await tcp.executeCmd(CMD_REFRESHDATA, "");
    return result;
  });
}
