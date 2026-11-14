import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { API_BASE_URL } from "@/lib/api-client";

/** A burst of punches becomes one refetch. */
const DEBOUNCE_MS = 300;
/** When the stream is refused (error page, 401, 404), try again after this. */
const RETRY_MS = 30_000;

/**
 * Live punches over Server-Sent Events. The server only says "new punches arrived"; this hook
 * then refetches the punch list, so permissions and filters are applied by the normal route.
 * The 30 s polling in `usePunches` stays as the backup if the stream cannot connect.
 */
export function usePunchesLive(enabled: boolean) {
  const client = useQueryClient();

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;

    let source: EventSource | null = null;
    let stopped = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;

    const refetch = () => {
      flushTimer = undefined;
      void client.invalidateQueries({ queryKey: ["punches"] });
    };

    const open = () => {
      if (stopped || source) return;
      const es = new EventSource(`${API_BASE_URL}/punches/stream`, { withCredentials: true });
      source = es;
      es.addEventListener("punch", () => {
        if (!flushTimer) flushTimer = setTimeout(refetch, DEBOUNCE_MS);
      });
      es.onerror = () => {
        if (es.readyState !== EventSource.CLOSED) return; // a short drop: the browser reconnects by itself
        es.close();
        source = null;
        if (!stopped) retryTimer = setTimeout(open, RETRY_MS);
      };
    };

    open();
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearTimeout(flushTimer);
      source?.close();
    };
  }, [enabled, client]);
}
