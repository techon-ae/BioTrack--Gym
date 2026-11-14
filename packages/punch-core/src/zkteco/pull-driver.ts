import type ZKLib from "node-zklib";
import { REQUEST_DATA } from "node-zklib/constants";
import type { DevicePunch, PullDriver, PullTarget } from "../types";
import { decodeAttendanceLogs } from "./attendance";
import { withZkConnection } from "./connection";

const pad = (n: number) => String(n).padStart(2, "0");

/** The library builds the Date from the device's wall-clock fields, so the local getters give them back. */
const wallClock = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

/**
 * Over TCP the logs are read and decoded here, because node-zklib assumes 40-byte records and
 * misreads terminals that use 49. UDP connections (old terminals) keep the library's decoder.
 */
async function readPunches(zk: ZKLib): Promise<DevicePunch[]> {
  if (zk.connectionType !== "tcp") {
    const { data } = await zk.getAttendances();
    return (data ?? []).map((r) => ({
      pin: String(r.deviceUserId),
      time: wallClock(r.recordTime),
      raw: { ...r, recordTime: wallClock(r.recordTime) },
    }));
  }

  const tcp = zk.zklibTcp;
  const { logCounts } = await tcp.getInfo();
  if (logCounts === 0) return [];
  await tcp.freeData();
  try {
    const reply = await tcp.readWithBuffer(REQUEST_DATA.GET_ATTENDANCE_LOGS);
    return decodeAttendanceLogs(reply.data, logCounts);
  } finally {
    await tcp.freeData().catch(() => undefined);
  }
}

/** ZKTeco-family terminals reachable over TCP (default port 4370). */
export class ZktecoPullDriver implements PullDriver {
  readonly protocol = "ZKTECO_PULL";

  fetch(target: PullTarget): Promise<DevicePunch[]> {
    return withZkConnection(target, "Downloading punches", readPunches);
  }
}
