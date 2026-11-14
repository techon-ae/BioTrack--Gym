import ZKLib from "node-zklib";
import type { PullTarget } from "../types";

const DEFAULT_TIMEOUT_MS = 15000;

export function withTimeout<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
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

/**
 * Opens a connection to a ZKTeco terminal (TCP 4370, UDP fallback), runs `work`, and always
 * disconnects. Errors come back as plain `Error`s that name the device.
 */
export async function withZkConnection<T>(
  { ip, port }: PullTarget,
  what: string,
  work: (zk: ZKLib, timeoutMs: number) => Promise<T>,
  timeoutMs: number = Number(process.env.PULL_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS
): Promise<T> {
  const zk = new ZKLib(ip, port, timeoutMs, 4000);
  try {
    await withTimeout(zk.createSocket(), timeoutMs, `Connecting to ${ip}:${port}`);
    return await withTimeout(work(zk, timeoutMs), timeoutMs * 4, what);
  } catch (err) {
    throw new Error(`${ip}:${port} - ${describeError(err)}`);
  } finally {
    await zk.disconnect().catch(() => undefined);
  }
}
