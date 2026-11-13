import { useEffect, useSyncExternalStore } from "react";
import { useQueryClient, type Query, type QueryClient } from "@tanstack/react-query";
import type { AttendanceLiveMessage } from "@biometric/shared";
import { API_BASE_URL } from "@/lib/api-client";

/**
 * Live attendance updates over Server-Sent Events.
 *
 * The server only says which employee-days changed; this hook then refetches the lists and
 * the open day check that show those days. Polling in useAttendance stays as the backup:
 * fast while not live, once a minute while live. If the stream cannot connect (blocked by a
 * proxy, switched off, logged out), the page simply keeps polling.
 */

/** Wait this long after a message before refetching, so a burst becomes one refetch. */
const DEBOUNCE_MS = 1_000;
/** A short drop (the server ends each stream after 15 minutes) does not count as offline. */
const OFFLINE_GRACE_MS = 10_000;
/** Close the stream when the tab has been hidden this long; reopen when it is shown. */
const HIDDEN_CLOSE_MS = 5 * 60_000;
/** When the stream is refused (error page, 401, 404), try again after this, doubling up to the max. */
const RETRY_MIN_MS = 30_000;
const RETRY_MAX_MS = 5 * 60_000;

// --- "Is the page live?" shared by every attendance hook ---------------------------------
let liveNow = false;
const listeners = new Set<() => void>();
function setLive(next: boolean) {
  if (next === liveNow) return;
  liveNow = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** True while a live stream is connected (then polling can be slow). */
export function useLiveStatus(): boolean {
  return useSyncExternalStore(subscribe, () => liveNow, () => false);
}

// --- Which cached queries a message touches ----------------------------------------------
type Day = AttendanceLiveMessage["days"][number];

function touches(query: Query, days: Day[], everything: boolean): boolean {
  const [root, kind, a, b] = query.queryKey as [string, string, unknown, unknown];
  if (root !== "attendance") return false;
  if (kind === "list" || kind === "mine") {
    if (everything) return true;
    const f = a as { from?: string; to?: string } | undefined;
    return days.some((d) => !f?.from || !f?.to || (d.workDate >= f.from && d.workDate <= f.to));
  }
  if (kind === "day") {
    if (everything) return true;
    // "me" is the employee portal's own day; its stream only carries that person's days.
    return days.some((d) => (a === d.employeeId || a === "me") && b === d.workDate);
  }
  return false;
}

function refresh(client: QueryClient, days: Day[], queue: boolean, everything: boolean) {
  if (everything || days.length) {
    void client.invalidateQueries({ predicate: (q) => touches(q, days, everything) });
  }
  if (queue || everything) void client.invalidateQueries({ queryKey: ["attendance", "queue"] });
}

/**
 * Keeps one live stream open while the attendance page is shown.
 * `mode` "team" uses /attendance/stream (needs daily_attendance read), "self" the employee portal's own stream.
 */
export function useAttendanceLive(mode: "team" | "self", enabled = true): boolean {
  const client = useQueryClient();
  const live = useLiveStatus();

  useEffect(() => {
    if (!enabled || typeof window === "undefined" || typeof EventSource === "undefined") return;

    const url = `${API_BASE_URL}/attendance/${mode === "self" ? "mine/stream" : "stream"}`;
    let source: EventSource | null = null;
    let stopped = false;
    let connectedBefore = false;
    let retryMs = RETRY_MIN_MS;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let offlineTimer: ReturnType<typeof setTimeout> | undefined;
    let hiddenTimer: ReturnType<typeof setTimeout> | undefined;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    let pending: { days: Map<string, Day>; queue: boolean; everything: boolean } = { days: new Map(), queue: false, everything: false };

    const flush = () => {
      flushTimer = undefined;
      const batch = pending;
      pending = { days: new Map(), queue: false, everything: false };
      refresh(client, [...batch.days.values()], batch.queue, batch.everything);
    };
    const schedule = () => {
      if (!flushTimer) flushTimer = setTimeout(flush, DEBOUNCE_MS);
    };

    const goingOffline = () => {
      if (!offlineTimer) offlineTimer = setTimeout(() => setLive(false), OFFLINE_GRACE_MS);
    };

    const open = () => {
      if (stopped || source) return;
      clearTimeout(retryTimer);
      const es = new EventSource(url, { withCredentials: true });
      source = es;

      es.onopen = () => {
        clearTimeout(offlineTimer);
        offlineTimer = undefined;
        retryMs = RETRY_MIN_MS;
        setLive(true);
        // Back after a drop: anything that changed meanwhile was missed, so refetch once.
        // (The first connection follows the page's own first fetch, so it needs none.)
        if (connectedBefore) {
          pending.everything = true;
          schedule();
        }
        connectedBefore = true;
      };
      es.addEventListener("change", (event) => {
        try {
          const msg = JSON.parse((event as MessageEvent<string>).data) as AttendanceLiveMessage;
          for (const d of msg.days) pending.days.set(`${d.employeeId}|${d.workDate}`, d);
          pending.queue ||= msg.queue;
          pending.everything ||= msg.refetchAll;
          schedule();
        } catch {
          // A message we cannot read: ignore it; polling still covers us.
        }
      });
      es.onerror = () => {
        goingOffline();
        if (es.readyState === EventSource.CLOSED) {
          // Refused (not a short drop): the browser will not retry by itself.
          es.close();
          source = null;
          retryTimer = setTimeout(open, retryMs);
          retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
        }
        // CONNECTING: the browser reconnects by itself.
      };
    };

    const close = () => {
      source?.close();
      source = null;
      clearTimeout(retryTimer);
      setLive(false);
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenTimer = setTimeout(close, HIDDEN_CLOSE_MS);
      } else {
        clearTimeout(hiddenTimer);
        open();
      }
    };

    open();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisibility);
      clearTimeout(hiddenTimer);
      clearTimeout(offlineTimer);
      clearTimeout(flushTimer);
      close();
    };
  }, [client, mode, enabled]);

  return live;
}
