/**
 * Device PINs: the number a person is known by on a biometric machine. The machine sends
 * "PIN 1050 at 09:02"; the PIN is the only link between a punch and a member.
 *
 * Pure rules shared by the API, the punch store and the web.
 */

/** Global rule (also a DB CHECK): letters and digits, 1 to 20, no spaces. Every brand accepts this much. */
export const PIN_PATTERN = /^[A-Za-z0-9]{1,20}$/;
export const PIN_MAX_LENGTH = 20;

/** A brand's own, stricter rule. Adding a brand later means one entry in DEVICE_PIN_RULES. */
export interface DevicePinRule {
  pattern: RegExp;
  /** Plain words for people, e.g. "numbers only, up to 9 digits". */
  label: string;
}

const ZKTECO: DevicePinRule = { pattern: /^[A-Za-z0-9]{1,9}$/, label: "letters and numbers, up to 9 characters" };

/**
 * Keyed by `devices.protocol`. Letters work only on ZKTeco models that have an alphanumeric
 * User ID setting switched on; others take digits only. 9 characters is the common firmware
 * default for the length (newer models allow more).
 */
export const DEVICE_PIN_RULES: Record<string, DevicePinRule> = {
  ZKTECO_ADMS: ZKTECO,
  ZKTECO_PULL: ZKTECO,
  // Timmy terminals number people, so a User ID with letters can never be put on one.
  TIMMY_WS: { pattern: /^[0-9]{1,9}$/, label: "numbers only, up to 9 digits" },
  TIMMY_HTTP: { pattern: /^[0-9]{1,9}$/, label: "numbers only, up to 9 digits" },
};

/** What is wrong with a PIN in general, in plain words, or null when it is fine. */
export function pinProblem(pin: string): string | null {
  const value = pin.trim();
  if (!value) return "Enter a User ID.";
  if (value.length > PIN_MAX_LENGTH) return `A User ID can be at most ${PIN_MAX_LENGTH} characters.`;
  if (!PIN_PATTERN.test(value)) return "Use letters and numbers only, with no spaces or symbols.";
  return null;
}

/** Why a machine of this protocol cannot take the PIN, or null when it can (or has no own rule). */
export function pinDeviceProblem(pin: string, protocol: string): string | null {
  const rule = DEVICE_PIN_RULES[protocol];
  if (!rule || rule.pattern.test(pin)) return null;
  return `This machine type takes ${rule.label}.`;
}

/** Next free PIN: one above the highest numeric PIN in use (terminated people included), at least 1001. */
export function suggestPin(existing: readonly string[]): string {
  let highest = 1000;
  for (const pin of existing) {
    if (/^[0-9]{1,15}$/.test(pin)) highest = Math.max(highest, Number(pin));
  }
  return String(highest + 1);
}

export interface PinCandidate {
  id: string;
  status: "ACTIVE" | "INACTIVE" | "TERMINATED" | string;
  /** "YYYY-MM-DD" or null. */
  joinDate: string | null;
  endDate: string | null;
}

const covers = (c: PinCandidate, date: string) =>
  (!c.joinDate || c.joinDate <= date) && (!c.endDate || date <= c.endDate);

/**
 * Who a punch with this PIN belongs to. A PIN can be reused after someone leaves, so several
 * people may have held it. In order: the person employed that day who has not left, anyone
 * employed that day, then the current (not terminated) holder. Never a random pick.
 */
export function pickMemberForPin(candidates: readonly PinCandidate[], localDate: string): string | null {
  const live = (c: PinCandidate) => c.status !== "TERMINATED";
  const pick =
    candidates.find((c) => live(c) && covers(c, localDate)) ??
    candidates.find((c) => covers(c, localDate)) ??
    candidates.find(live);
  return pick?.id ?? null;
}

// ---- ZKTeco ADMS (push) user commands --------------------------------------------------
// Syntax confirmed by the open-source s0x90/zkteco-adms library on ZAM180 and SpeedFace
// firmware ("USER ADD" and "DATA DEL" are refused there). Not yet tried on our own hardware.

/** Names travel inside a tab-separated line: no tabs or line breaks, and short. */
export function deviceName(name: string, max = 24): string {
  return name.replace(/[\t\r\n=]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Add or update a user. No privilege field, so a machine admin is never demoted. */
export const admsUserUpsert = (pin: string, name: string) => `DATA UPDATE USERINFO PIN=${pin}\tName=${deviceName(name)}`;

export const admsUserDelete = (pin: string) => `DATA DELETE USERINFO PIN=${pin}`;

/**
 * A face photo for a visible-light face machine (`BIOPHOTO`, Type 9; Size is the base64 length).
 * From the ZKTeco push protocol (3.x); older infrared-face machines ignore or refuse it.
 */
export const admsFacePhoto = (pin: string, base64Jpeg: string) =>
  `DATA UPDATE BIOPHOTO PIN=${pin}\tType=9\tSize=${base64Jpeg.length}\tContent=${base64Jpeg}\tFormat=0\tUrl=\tPostBackTmpFlag=0`;

// ---- API shapes -------------------------------------------------------------------------

export type DeviceUserState = "PENDING" | "SENT" | "DONE" | "FAILED" | "UNSUPPORTED";

/** How a person stands on the machines of their branch that receive members. */
export interface PinMachines {
  /** Machines that should hold the person. */
  total: number;
  done: number;
  waiting: number;
  failed: number;
  unsupported: number;
  /** First problem in words, when any. */
  problem: string | null;
}

export interface PinRow {
  memberId: string;
  memberName: string;
  memberCode: string;
  status: string;
  branchId: string;
  branchName: string | null;
  departmentName: string | null;
  pin: string;
  machines: PinMachines;
}

export interface PinsPage {
  items: PinRow[];
  total: number;
  page: number;
  pageSize: number;
  summary: { withPin: number; waiting: number; failed: number; unknownPins: number };
}

/** A PIN the machines sent that no member owns. */
export interface UnknownPin {
  pin: string;
  deviceId: string | null;
  deviceName: string | null;
  branchName: string | null;
  punches: number;
  firstSeen: string;
  lastSeen: string;
}

export interface PinCheck {
  problem: string | null;
  /** Someone else (not terminated) already holds it; name only when in the caller's reach. */
  takenBy: { id: string; name: string | null } | null;
  /** Machines in the member's branch that cannot take this PIN. */
  warnings: string[];
}

export interface MachineSync {
  deviceId: string;
  name: string;
  branchId: string;
  branchName: string | null;
  connectionMode: string;
  protocol: string;
  syncUsers: boolean;
  lastSeenAt: string | null;
  counts: Record<DeviceUserState, number>;
  /** Plain words when this machine cannot receive members at all. */
  limitation: string | null;
}
