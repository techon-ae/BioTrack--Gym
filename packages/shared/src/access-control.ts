/**
 * Doors, areas, access hours and device commands (BioTrack Gym phase 5), as pure functions:
 *  - which commands a terminal type can take,
 *  - checks for the weekly hours of an access time zone,
 *  - the main rule: a member opens a door only with an active, paid-up plan that covers it.
 * Nothing here talks to a terminal or the database.
 */
import { addDays } from "./dates.ts";
import { currentStatus, type SubscriptionStatus } from "./memberships.ts";

// ── Doors ─────────────────────────────────────────────────────────────

export const ANTI_PASSBACK_SIDES = ["NONE", "IN", "OUT"] as const;
export type AntiPassbackSide = (typeof ANTI_PASSBACK_SIDES)[number];
export const ANTI_PASSBACK_LABEL: Record<AntiPassbackSide, string> = {
  NONE: "Not checked",
  IN: "In (entry)",
  OUT: "Out (exit)",
};

export const MAX_DOOR_NO = 8;

// ── Access time zones ─────────────────────────────────────────────────

/** One open window of an access time zone: weekday 0 (Sunday) to 6, local "HH:MM" times. */
export interface AccessWindowInput {
  day: number;
  from: string;
  to: string;
}

/** The slot numbers a terminal can hold; 1 is its own "always open" zone, so ours start at 2. */
export const TZ_SLOT_MIN = 2;
export const TZ_SLOT_MAX = 50;

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/**
 * Why the hours cannot be saved, or null. A terminal keeps one window per weekday, so a day may
 * appear once, and a window must end after it starts (use two zones for a split day).
 */
export function windowsProblem(windows: readonly AccessWindowInput[]): string | null {
  const seen = new Set<number>();
  for (const w of windows) {
    if (!Number.isInteger(w.day) || w.day < 0 || w.day > 6) return "Use a weekday from Sunday to Saturday.";
    if (!TIME_PATTERN.test(w.from) || !TIME_PATTERN.test(w.to)) return "Use times like 06:00.";
    if (w.from >= w.to) return `${WEEKDAY_NAMES[w.day]}: the end time must be after the start time.`;
    if (seen.has(w.day)) return `${WEEKDAY_NAMES[w.day]} has two windows. A terminal keeps one window per day.`;
    seen.add(w.day);
  }
  return null;
}

/** "Every day 06:00-23:00", "Mon-Fri 06:00-22:00", or the days one by one. */
export function windowsText(windows: readonly AccessWindowInput[]): string {
  if (windows.length === 0) return "Never open";
  const sorted = [...windows].sort((a, b) => a.day - b.day);
  const short = (d: number) => WEEKDAY_NAMES[d].slice(0, 3);
  const same = sorted.every((w) => w.from === sorted[0].from && w.to === sorted[0].to);
  if (same) {
    const days = sorted.map((w) => w.day);
    const label =
      days.length === 7
        ? "Every day"
        : days.every((d, i) => i === 0 || d === days[i - 1] + 1) && days.length > 2
          ? `${short(days[0])}-${short(days[days.length - 1])}`
          : days.map(short).join(", ");
    return `${label} ${sorted[0].from}-${sorted[0].to}`;
  }
  return sorted.map((w) => `${short(w.day)} ${w.from}-${w.to}`).join(", ");
}

/** The lowest free slot (2 to 50), or null when all are used. */
export function nextFreeSlot(used: readonly number[]): number | null {
  const taken = new Set(used);
  for (let n = TZ_SLOT_MIN; n <= TZ_SLOT_MAX; n++) if (!taken.has(n)) return n;
  return null;
}

// ── Device commands ───────────────────────────────────────────────────

export const DEVICE_COMMAND_KINDS = [
  "REBOOT",
  "INFO",
  "OPEN_DOOR",
  "ENROLL",
  "CUSTOM",
  "IMPORT_USERS",
  "IMPORT_FACES",
  "IMPORT_FINGERPRINTS",
  "IMPORT_LOGS",
  "CLEAR_ATTENDANCE",
  "CLEAR_PHOTOS",
  "CLEAR_ALL",
  "EDIT_LICENSE",
] as const;
export type DeviceCommandKind = (typeof DEVICE_COMMAND_KINDS)[number];

export const DEVICE_COMMAND_LABEL: Record<DeviceCommandKind, string> = {
  REBOOT: "Restart",
  INFO: "Read info",
  OPEN_DOOR: "Open door",
  ENROLL: "Enroll remotely",
  CUSTOM: "Custom command",
  IMPORT_USERS: "Import users",
  IMPORT_FACES: "Import faces",
  IMPORT_FINGERPRINTS: "Import fingerprints",
  IMPORT_LOGS: "Import attendance logs",
  CLEAR_ATTENDANCE: "Clear attendance logs",
  CLEAR_PHOTOS: "Clear photos",
  CLEAR_ALL: "Clear all data",
  EDIT_LICENSE: "Edit license",
};

/** Commands that erase data on the terminal: the screen asks for a typed confirmation. */
export const DESTRUCTIVE_COMMANDS: readonly DeviceCommandKind[] = ["CLEAR_ATTENDANCE", "CLEAR_PHOTOS", "CLEAR_ALL"];

/** How a terminal is reached, from `devices.protocol`. */
export type DeviceLink = "TCP" | "PUSH" | "OTHER";

export const deviceLinkOf = (protocol: string): DeviceLink =>
  protocol === "ZKTECO_PULL" ? "TCP" : protocol === "ZKTECO_ADMS" ? "PUSH" : "OTHER";

const PUSH_UNCONFIRMED =
  "The command text for push terminals is not confirmed for this action. Use Custom command with the text from your terminal's manual.";

/**
 * Whether a terminal type can take a command, and why not. TCP (the server connects to port 4370)
 * uses the opcodes of the community protocol notes. Push (ADMS) only has the command texts that
 * public sources confirm; the rest wait until they are confirmed on a real terminal. License is
 * only a record kept by the software, so every type has it.
 */
export function deviceCommandSupport(kind: DeviceCommandKind, protocol: string): { ok: boolean; reason?: string } {
  if (kind === "EDIT_LICENSE") return { ok: true };
  // Timmy terminals (they connect in over WebSocket): only the door command from the vendor's SDK is sent.
  if (protocol === "TIMMY_WS") {
    return kind === "OPEN_DOOR" ? { ok: true } : { ok: false, reason: "Timmy terminals take only Open door from here." };
  }
  const link = deviceLinkOf(protocol);
  if (link === "OTHER") return { ok: false, reason: "Commands are sent to ZKTeco terminals only." };
  if (link === "PUSH") {
    return kind === "INFO" || kind === "CUSTOM" || kind === "IMPORT_USERS" ? { ok: true } : { ok: false, reason: PUSH_UNCONFIRMED };
  }
  switch (kind) {
    case "IMPORT_FACES":
      return { ok: false, reason: "Faces cannot be read over the terminal's network link with the documented commands." };
    case "IMPORT_FINGERPRINTS":
      return { ok: false, reason: "Fingerprint download is not documented for the terminal's network link." };
    case "CLEAR_PHOTOS":
      return { ok: false, reason: "Clearing photos is not documented for the terminal's network link." };
    default:
      return { ok: true };
  }
}

// ── Access follows the plan ───────────────────────────────────────────

export interface AccessSubscription {
  status: SubscriptionStatus;
  startDate: string;
  endDate: string;
  totalCents: number;
  paidCents: number;
  branchId: string;
  /** Doors the plan opens; empty = every door of the branch. */
  planDoorIds: readonly string[];
  /** Slot of the plan's access time zone; null = the plan sets no hours. */
  planTimezoneSlot: number | null;
}

export interface AccessDoor {
  id: string;
  branchId: string;
  isActive: boolean;
  /** Slot of the door's own hours; used when the plan sets none. */
  timezoneSlot: number | null;
}

/** Why a subscription does not open doors today, or null when it does. */
export function subscriptionBlock(sub: AccessSubscription, today: string, graceDays = 0): string | null {
  if (sub.paidCents < sub.totalCents) return "Not paid in full.";
  const status = currentStatus(sub, today);
  if (status === "STOPPED") return "Stopped.";
  if (status === "CANCELLED") return "Cancelled.";
  if (status === "PENDING") return "Not started yet.";
  // An ended plan still opens doors for the grace days.
  if (status === "EXPIRED" && today > addDays(sub.endDate, graceDays)) return "Ended.";
  return null;
}

export interface DoorAccess {
  allowed: boolean;
  /** Why not (the first reason found), or "" when allowed. */
  reason: string;
  /** Doors the member may open. */
  doorIds: string[];
  /** Hour slots to put on the terminal (at most 3); empty = no extra limit. */
  timezoneSlots: number[];
  /** Last day the access holds (end date plus grace), or null when not allowed. */
  until: string | null;
}

const MAX_USER_SLOTS = 3;

/**
 * The main rule: a member opens a door only with an active, paid-up plan that covers it.
 * `doors` are the doors in question (those of one terminal, or of the branch). A plan with no door
 * list opens every door of its branch. When every plan that applies sets hours, the member gets
 * those hours (at most three); if any plan sets none, there is no extra limit.
 */
export function memberDoorAccess(
  subs: readonly AccessSubscription[],
  doors: readonly AccessDoor[],
  today: string,
  graceDays = 0
): DoorAccess {
  if (subs.length === 0) return { allowed: false, reason: "No membership.", doorIds: [], timezoneSlots: [], until: null };

  let firstReason = "";
  const doorIds = new Set<string>();
  const slots = new Set<number>();
  let unlimited = false;
  let until = null as string | null;
  for (const sub of subs) {
    const block = subscriptionBlock(sub, today, graceDays);
    if (block) {
      firstReason ||= block;
      continue;
    }
    const covered = doors.filter((d) => d.isActive && d.branchId === sub.branchId && (sub.planDoorIds.length === 0 || sub.planDoorIds.includes(d.id)));
    if (covered.length === 0) {
      firstReason ||= "The plan does not open these doors.";
      continue;
    }
    const last = addDays(sub.endDate, graceDays);
    until = until === null || last > until ? last : until;
    for (const d of covered) {
      doorIds.add(d.id);
      const slot = sub.planTimezoneSlot ?? d.timezoneSlot;
      if (slot === null) unlimited = true;
      else slots.add(slot);
    }
  }
  if (doorIds.size === 0) return { allowed: false, reason: firstReason || "No active plan.", doorIds: [], timezoneSlots: [], until: null };

  const timezoneSlots = unlimited ? [] : [...slots].sort((a, b) => a - b).slice(0, MAX_USER_SLOTS);
  return { allowed: true, reason: "", doorIds: [...doorIds], timezoneSlots, until };
}
