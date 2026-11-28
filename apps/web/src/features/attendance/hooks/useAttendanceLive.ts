import { useEffect, useSyncExternalStore } from "react";
import { useQueryClient, type Query, type QueryClient } from "@tanstack/react-query";
import type { AttendanceLiveMessage } from "@biometric/shared";
import { API_BASE_URL } from "@/lib/api-client";
import { openLiveStream } from "@/lib/live-stream";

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

// --- "Is the page live?" shared by every attendance hook ---------------------------------
// undefined: not known yet (connecting, or closed because the tab is hidden).
let liveNow: boolean | undefined;
const listeners = new Set<() => void>();
function setLive(next: boolean | undefined) {
  if (next === liveNow) return;
  liveNow = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** True while a live stream is connected (then polling can be slow), false once it has failed. */
export function useLiveStatus(): boolean | undefined {
  return useSyncExternalStore(subscribe, () => liveNow, () => undefined);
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
 * Keeps one live stream open while the attendance page is shown (closed while the tab is hidden).
 * `mode` "team" uses /attendance/stream (needs daily_attendance read), "self" the employee portal's own stream.
 */
export function useAttendanceLive(mode: "team" | "self", enabled = true): boolean | undefined {
  const client = useQueryClient();
  const live = useLiveStatus();

  useEffect(() => {
    if (!enabled || typeof window === "undefined" || typeof EventSource === "undefined") return;

    const url = `${API_BASE_URL}/attendance/${mode === "self" ? "mine/stream" : "stream"}`;
    let offlineTimer: ReturnType<typeof setTimeout> | undefined;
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

    const settle = () => {
      clearTimeout(offlineTimer);
      offlineTimer = undefined;
    };

    const close = openLiveStream(url, {
      onOpen: (again) => {
        settle();
        setLive(true);
        // Back after a gap: anything that changed meanwhile was missed, so refetch once.
        // (The first connection follows the page's own first fetch, so it needs none.)
        if (again) {
          pending.everything = true;
          schedule();
        }
      },
      onError: () => {
        if (!offlineTimer) offlineTimer = setTimeout(() => setLive(false), OFFLINE_GRACE_MS);
      },
      onPause: () => {
        settle();
        setLive(undefined);
      },
      events: {
        change: (data) => {
          try {
            const msg = JSON.parse(data) as AttendanceLiveMessage;
            for (const d of msg.days) pending.days.set(`${d.employeeId}|${d.workDate}`, d);
            pending.queue ||= msg.queue;
            pending.everything ||= msg.refetchAll;
            schedule();
          } catch {
            // A message we cannot read: ignore it; polling still covers us.
          }
        },
      },
    });

    return () => {
      settle();
      clearTimeout(flushTimer);
      close();
      setLive(undefined);
    };
  }, [client, mode, enabled]);

  return live;
}
