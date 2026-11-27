// Whether a terminal is online, shared by the company's Devices page and the Super Admin console.

/** A device that called within this time counts as online when there is no live link to ask. */
export const DEVICE_ONLINE_WINDOW_MS = 100 * 1000;

export type DeviceStatus = "ONLINE" | "OFFLINE" | "NEVER";

/**
 * `liveOnline` is what the server's live link says (true or false); null or undefined means it cannot tell,
 * and the time the device was last heard from decides.
 */
export function deviceStatus(
  lastSeenAt: string | Date | null | undefined,
  liveOnline?: boolean | null,
  now: number = Date.now()
): DeviceStatus {
  if (liveOnline === true) return "ONLINE";
  if (!lastSeenAt) return "NEVER";
  if (liveOnline === false) return "OFFLINE";
  return now - new Date(lastSeenAt).getTime() <= DEVICE_ONLINE_WINDOW_MS ? "ONLINE" : "OFFLINE";
}
