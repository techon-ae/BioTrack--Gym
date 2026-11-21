export const PUNCH_STATES = ["CHECK_IN", "CHECK_OUT", "BREAK_OUT", "BREAK_IN", "OT_IN", "OT_OUT", "UNKNOWN"] as const;
export const VERIFY_MODES = ["FINGERPRINT", "FACE", "CARD", "PASSWORD", "OTHER"] as const;
export type PunchStateValue = (typeof PUNCH_STATES)[number];
export type VerifyModeValue = (typeof VERIFY_MODES)[number];

/** The standard punch every source (push JSON, pull drivers) produces: PIN + device-local time. */
export interface DevicePunch {
  pin: string;
  /** Device wall-clock time "YYYY-MM-DD HH:mm:ss" in the branch time zone. */
  time: string;
  state?: PunchStateValue;
  verifyMode?: VerifyModeValue;
  /** The record exactly as the device gave it (pull drivers). Stored in raw_payload; defaults to this punch. */
  raw?: unknown;
}

export type PunchSource = "DEVICE_PUSH" | "DEVICE_PULL";

export interface IngestResult {
  received: number;
  saved: number;
  duplicates: number;
  unmatched: number;
  rejected: { index: number; reason: string }[];
}

/** Who a batch of punches belongs to, resolved from the device (never from the payload). */
export interface DeviceContext {
  deviceId: string;
  organizationId: string;
  timezone: string;
  orgStatus: string;
  isActive: boolean;
  /** The device's "Sync data from this device" switch. Off (false) means nothing it sends is stored. Missing counts as on. */
  syncFromDevice?: boolean;
}

export interface PullTarget {
  ip: string;
  port: number;
  /** Login the device itself asks for (only some brands). */
  password?: string | null;
  /** Where the last pull reached; drivers may skip older records. Null on the first pull. */
  since?: Date | null;
}

/**
 * One driver per device protocol. A driver only talks to the device and returns the
 * standard punch shape; storing, time zones, duplicates and employee matching are done by
 * `storePunches`.
 */
export interface PullDriver {
  /** Value of `devices.protocol` this driver handles. */
  readonly protocol: string;
  fetch(target: PullTarget): Promise<DevicePunch[]>;
}
