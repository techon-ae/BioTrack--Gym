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
export function buildHandshake(serialNumber: string): string {
  return [
    `GET OPTION FROM: ${serialNumber}`,
    "ErrorDelay=60",
    `Delay=${POLL_INTERVAL_SECONDS}`,
  ].join("\n");
}

const toReport = (fields: Record<string, string>): CommandReport | null => {
  const id = Number(fields.ID);
  const returnCode = Number(fields.Return);
  return Number.isInteger(id) && Number.isInteger(returnCode) ? { id, returnCode } : null;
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
