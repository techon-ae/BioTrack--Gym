import { Injectable } from "@nestjs/common";
import ZKLib from "node-zklib";
import type { DevicePunchDto } from "../dto/push-punches.dto";
import type { PullDriver, PullTarget } from "./pull-driver.interface";

const pad = (n: number) => String(n).padStart(2, "0");

/** The library builds the Date from the device's wall-clock fields, so the local getters give them back. */
const wallClock = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

function withTimeout<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms / 1000}s`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** The library rejects with its own ZKError object (not an Error), so turn it into readable text. */
function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  const e = err as { toast?: () => string; err?: { message?: string; code?: string } } | null;
  const text = typeof e?.toast === "function" ? e.toast() : e?.err?.message;
  const code = e?.err?.code;
  return `${text || "Unknown device error"}${code ? ` [${code}]` : ""}`;
}

/** ZKTeco-family terminals reachable over TCP (default port 4370). */
@Injectable()
export class ZktecoPullDriver implements PullDriver {
  readonly protocol = "ZKTECO_PULL";

  async fetch({ ip, port }: PullTarget): Promise<DevicePunchDto[]> {
    const timeoutMs = Number(process.env.PULL_TIMEOUT_MS) || 15000;
    const zk = new ZKLib(ip, port, timeoutMs, 4000);
    try {
      await withTimeout(zk.createSocket(), timeoutMs, `Connecting to ${ip}:${port}`);
      const { data } = await withTimeout(zk.getAttendances(), timeoutMs * 4, "Downloading punches");
      return (data ?? []).map((r) => ({ pin: String(r.deviceUserId), time: wallClock(r.recordTime) }));
    } catch (err) {
      throw new Error(`${ip}:${port} - ${describeError(err)}`);
    } finally {
      await zk.disconnect().catch(() => undefined);
    }
  }
}
