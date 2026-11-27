import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { API_BASE_URL } from "@/lib/api-client";
import { openLiveStream } from "@/lib/live-stream";

/** A burst of punches becomes one refetch. */
const DEBOUNCE_MS = 300;

/**
 * Live punches over Server-Sent Events. The server only says "new punches arrived"; this hook
 * then refetches the punch list, so permissions and filters are applied by the normal route.
 * The 30 s polling in `usePunches` stays as the backup if the stream cannot connect.
 */
export function usePunchesLive(enabled: boolean) {
  const client = useQueryClient();

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;

    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    const refetch = () => {
      flushTimer = undefined;
      void client.invalidateQueries({ queryKey: ["punches"] });
    };
    const schedule = () => {
      if (!flushTimer) flushTimer = setTimeout(refetch, DEBOUNCE_MS);
    };

    const close = openLiveStream(`${API_BASE_URL}/punches/stream`, {
      // Punches that arrived while the tab was hidden were not announced to it.
      onOpen: (again) => again && schedule(),
      events: { punch: schedule },
    });

    return () => {
      clearTimeout(flushTimer);
      close();
    };
  }, [enabled, client]);
}
