import type { DevicePunchDto } from "../dto/push-punches.dto";

export interface PullTarget {
  ip: string;
  port: number;
}

/**
 * One driver per device protocol. A driver only talks to the device and returns the
 * standard punch shape (PIN + device-local "YYYY-MM-DD HH:mm:ss"); storing, time zones,
 * duplicates and employee matching are done by the shared PunchIngestService.
 */
export interface PullDriver {
  /** Value of `devices.protocol` this driver handles. */
  readonly protocol: string;
  fetch(target: PullTarget): Promise<DevicePunchDto[]>;
}
