/**
 * ZKTeco push (ADMS / iClock) wire format, as pure functions with no I/O.
 *
 * The device polls the server over HTTP. Pending work is returned as text lines
 * `C:<id>:<command>`, and the device reports each result as `ID=<id>&Return=<code>`.
 *
 * ASSUMPTION: the SMS command field names and the `DATA UPDATE SMS` / `USER_SMS` syntax
 * follow the public ZKTeco push SDK documentation. Firmware versions differ, so confirm
 * them against a real terminal. Everything device-specific lives in this file.
 */

import type { DevicePunch, PunchStateValue, VerifyModeValue } from "@biometric/punch-core";

export type MessageKind = "PRIVATE" | "PUBLIC";

/** SMS tags the device uses to decide who sees a message. */
export const SMS_TAG = { PUBLIC: 253, PERSONAL: 254 } as const;

/** Seconds between device polls, sent in the handshake. */
export const POLL_INTERVAL_SECONDS = 10;

/**
 * One delivery can need several device commands (a private message needs the SMS record
 * and a link to the user). Each command id is `deliveryCommandId * COMMAND_PARTS + part`.
 */
export const COMMAND_PARTS = 10;

export interface DeviceCommand {
  id: number;
  line: string;
}

export interface SmsDelivery {
  /** The delivery's numeric `command_id`; also used as the SMS record id on the device. */
  commandId: number;
  kind: MessageKind;
  content: string;
  startsAt: Date;
  durationMinutes: number;
  /** IANA time zone of the device's branch; the device clock is local time. */
  timeZone: string;
  /** Device PIN of the target employee; required for PRIVATE messages. */
  employeePin: string | null;
}

export interface CommandReport {
  /** Command id as sent to the device. */
  id: number;
  /** 0 is success; negative values are errors. */
  returnCode: number;
}

export const toCommandId = (deliveryCommandId: number, part: number): number =>
  deliveryCommandId * COMMAND_PARTS + part;

export const fromCommandId = (id: number): { deliveryCommandId: number; part: number } => ({
  deliveryCommandId: Math.floor(id / COMMAND_PARTS),
  part: id % COMMAND_PARTS,
});

/** The part whose success means the whole delivery succeeded (commands run in order). */
export const lastPartOf = (kind: MessageKind): number => (kind === "PRIVATE" ? 1 : 0);

/** The device uses tab and line breaks as separators, so they cannot appear in the text. */
export function sanitizeSmsText(text: string): string {
  return text.replace(/[\t\r\n]+/g, " ").trim();
}

/** `YYYY-MM-DD HH:MM:SS` in the given time zone (UTC when the zone is unknown). */
export function formatDeviceTime(date: Date, timeZone: string): string {
  const options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  };
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", { ...options, timeZone }).formatToParts(date);
  } catch {
    parts = new Intl.DateTimeFormat("en-CA", { ...options, timeZone: "UTC" }).formatToParts(date);
  }
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

/** The device commands that show one message: an SMS record, plus a user link when private. */
export function buildSmsCommands(delivery: SmsDelivery): DeviceCommand[] {
  const isPrivate = delivery.kind === "PRIVATE";
  const sms = [
    `DATA UPDATE SMS MSG=${sanitizeSmsText(delivery.content)}`,
    `TAG=${isPrivate ? SMS_TAG.PERSONAL : SMS_TAG.PUBLIC}`,
    `UID=${delivery.commandId}`,
    `MIN=${delivery.durationMinutes}`,
    `StartTime=${formatDeviceTime(delivery.startsAt, delivery.timeZone)}`,
  ].join("\t");

  const commands: DeviceCommand[] = [{ id: toCommandId(delivery.commandId, 0), line: sms }];

  if (isPrivate) {
    if (!delivery.employeePin) {
      throw new Error("A private message needs the employee's device PIN.");
    }
    commands.push({
      id: toCommandId(delivery.commandId, 1),
      line: `DATA UPDATE USER_SMS PIN=${delivery.employeePin}\tUID=${delivery.commandId}`,
    });
  }
  return commands;
}

/** Body of the `getrequest` reply: one `C:<id>:<command>` line per command, or `OK` when idle. */
export function formatCommandLines(commands: DeviceCommand[]): string {
  return commands.length === 0 ? "OK" : commands.map((c) => `C:${c.id}:${c.line}`).join("\n");
}

/** Body of the first `cdata` reply: tells the device how to behave and how often to poll. */
/**
 * Hours the time zone is ahead of UTC right now (e.g. Asia/Dubai: 4, Asia/Kolkata: 5.5). The
 * terminal sets its clock from the server (HTTP Date, in UTC) plus this offset; without it, it
 * uses its factory zone (UTC+8) and stamps punches hours off.
 */
export function utcOffsetHours(timeZone: string, at: Date = new Date()): number {
  const whole = new Date(Math.floor(at.getTime() / 1000) * 1000);
  const local = new Date(formatDeviceTime(whole, timeZone).replace(" ", "T") + "Z");
  return Math.round((local.getTime() - whole.getTime()) / 900_000) / 4;
}

export function buildHandshake(serialNumber: string, timeZone: string): string {
  return [
    `GET OPTION FROM: ${serialNumber}`,
    `TimeZone=${utcOffsetHours(timeZone)}`,
    "ErrorDelay=60",
    `Delay=${POLL_INTERVAL_SECONDS}`,
    // Ask for punches to be uploaded as they happen; unacknowledged ones are resent.
    "Stamp=9999",
    "ATTLOGStamp=None",
    "Realtime=1",
    // AttLog: punches. OpLog, UserPic, BioPhoto: face photos enrolled on the terminal.
    "TransFlag=TransData AttLog OpLog EnrollUser ChgUser UserPic BioPhoto",
    "TransInterval=1",
  ].join("\n");
}

const MAX_COMMAND_ID = 2_147_483_647 * 10 + 9;

const toReport = (fields: Record<string, string>): CommandReport | null => {
  const id = Number(fields.ID);
  const returnCode = Number(fields.Return);
  // Command ids are a database integer times ten plus a part number: anything else is not ours.
  return Number.isInteger(id) && id >= 0 && id <= MAX_COMMAND_ID && Number.isInteger(returnCode) ? { id, returnCode } : null;
};

/**
 * Reads the command results a device posts to `devicecmd`. Firmware sends either raw text
 * lines (`ID=1&Return=0&CMD=DATA`) or a form-encoded body that arrives as an object.
 */
export function parseCommandReports(body: unknown): CommandReport[] {
  if (typeof body === "string") {
    return body
      .split(/\r?\n/)
      .map((line) => toReport(Object.fromEntries(new URLSearchParams(line.trim()))))
      .filter((r): r is CommandReport => r !== null);
  }
  if (body && typeof body === "object") {
    const fields = Object.fromEntries(
      Object.entries(body as Record<string, unknown>).map(([k, v]) => [k, String(v)])
    );
    const report = toReport(fields);
    return report ? [report] : [];
  }
  return [];
}

/** ADMS verify codes in an ATTLOG line (differs from the pull protocol's numbering). */
const ADMS_VERIFY: Record<number, VerifyModeValue> = { 0: "PASSWORD", 1: "FINGERPRINT", 2: "CARD", 15: "FACE" };

/** ADMS punch state codes in an ATTLOG line. */
const ADMS_STATE: Record<number, PunchStateValue> = {
  0: "CHECK_IN",
  1: "CHECK_OUT",
  2: "BREAK_OUT",
  3: "BREAK_IN",
  4: "OT_IN",
  5: "OT_OUT",
};

const ATTLOG_TIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

/**
 * Reads the body of `POST /iclock/cdata?table=ATTLOG`: one tab-separated line per punch,
 * `PIN  YYYY-MM-DD HH:MM:SS  state  verify  workcode ...`. The time is the terminal's wall clock.
 * `bad` counts lines that could not be read (skipped, never guessed).
 */
export function parseAttLog(body: unknown): { punches: DevicePunch[]; bad: number } {
  const punches: DevicePunch[] = [];
  let bad = 0;
  if (typeof body !== "string") return { punches, bad };
  for (const line of body.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const f = line.split("\t");
    const pin = f[0]?.trim();
    const time = f[1]?.trim();
    if (!pin || pin.length > 20 || !time || !ATTLOG_TIME.test(time)) {
      bad++;
      continue;
    }
    const state = f[2] ? Number(f[2]) : NaN;
    const verify = f[3] ? Number(f[3]) : NaN;
    punches.push({
      pin,
      time,
      state: ADMS_STATE[state] ?? "UNKNOWN",
      verifyMode: ADMS_VERIFY[verify] ?? "OTHER",
      raw: { line: line.trim().slice(0, 200), via: "adms" },
    });
  }
  return { punches, bad };
}

export interface UploadedPhoto {
  pin: string;
  /** Decoded image bytes (JPEG only; anything else is dropped). */
  data: Buffer;
}

/**
 * Reads face photos a terminal uploads: `POST /iclock/cdata?table=BIOPHOTO` and the `USERPIC` /
 * `BIOPHOTO` lines of `table=OPERLOG`. Each line is `[USERPIC|BIOPHOTO ]PIN=1\tFileName=..\tSize=..\tContent=<base64>`.
 * Only JPEG photos are kept; template-only lines (no Content) and other OPERLOG lines are skipped.
 */
export function parsePhotoUploads(body: unknown, maxBytes: number): UploadedPhoto[] {
  if (typeof body !== "string") return [];
  const photos: UploadedPhoto[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    const m = /^(?:(USERPIC|BIOPHOTO)\s+)?(PIN=.*)$/.exec(line);
    if (!m) continue;
    // OPERLOG also carries USER / FP / FACE lines with PIN=; only photo lines matter here.
    if (!m[1] && !line.includes("Content=")) continue;
    const fields: Record<string, string> = {};
    for (const part of m[2].split("\t")) {
      const eq = part.indexOf("=");
      if (eq > 0) fields[part.slice(0, eq)] = part.slice(eq + 1);
    }
    const pin = fields.PIN?.trim();
    const content = fields.Content?.trim();
    if (!pin || pin.length > 20 || !content) continue;
    const data = Buffer.from(content.replace(/^data:image\/\w+;base64,/, ""), "base64");
    if (data.length < 100 || data.length > maxBytes) continue;
    if (!(data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff)) continue;
    photos.push({ pin, data });
  }
  return photos;
}

/** Asks the terminal to upload its whole user table (answered at `POST /iclock/querydata`). Unconfirmed against real firmware. */
export const ADMS_USER_QUERY = "DATA QUERY tablename=USERINFO,fielddesc=*,filter=*";

/** Command id of that query: part 4 is free (messages use 0 and 1, user rows 5 to 8) and the number stays small for 32-bit firmware. */
export const userQueryCommandId = (now: Date = new Date()): number => (Math.floor(now.getTime() / 60_000) % 100_000_000) * 10 + 4;

export interface UploadedUser {
  pin: string;
  name: string;
  isDeviceAdmin: boolean;
  cardNumber: number | null;
}

/**
 * Reads people a terminal reports: `USER PIN=1<TAB>Name=Jane<TAB>Pri=0<TAB>Passwd=<TAB>Card=<TAB>Grp=1 ...` lines of an OPERLOG
 * upload (sent when someone is enrolled or changed) and the rows of the answer to our user query
 * (`USERINFO PIN=..` or bare `PIN=..`, with `bare` on). Photo, fingerprint and face lines are not people and are skipped.
 */
export function parseUserUploads(body: unknown, bare = false): UploadedUser[] {
  if (typeof body !== "string") return [];
  const users: UploadedUser[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    const m = /^(?:(USER|USERINFO)\s+)?(PIN=.*)$/.exec(line);
    if (!m || (!m[1] && !bare) || line.includes("Content=")) continue;
    const fields: Record<string, string> = {};
    for (const part of m[2].split("\t")) {
      const eq = part.indexOf("=");
      if (eq > 0) fields[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
    }
    const pin = fields.PIN;
    if (!pin || pin.length > 20) continue;
    const card = Number((fields.Card ?? "").replace(/\D/g, ""));
    const privilege = fields.Pri ?? "";
    users.push({
      pin,
      name: (fields.Name ?? "").slice(0, 100),
      isDeviceAdmin: privilege !== "" && privilege !== "0",
      cardNumber: Number.isFinite(card) && card > 0 ? card : null,
    });
  }
  return users;
}
