import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { API_BASE_URL } from "@/lib/api-client";
import type { DeviceItem } from "../services/devices.service";

/** When the stream is refused (error page, 401, 404), try again after this. */
const RETRY_MS = 30_000;

/**
 * Online / Offline over Server-Sent Events: the server says the moment a device connects or drops,
 * and this hook writes it into the cached device list. The 10 s refetch in `useDevices` stays as the
 * backup, so the page still works if the stream cannot connect.
 */
export function useDevicesLive(enabled: boolean, queryKey: readonly unknown[]) {
  const client = useQueryClient();

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;

    let source: EventSource | null = null;
    let stopped = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const apply = (states: Record<string, boolean>) => {
      client.setQueryData<DeviceItem[]>(queryKey, (old) =>
        old ? old.map((d) => (d.id in states ? { ...d, liveOnline: states[d.id], ...(states[d.id] && { lastSeenAt: new Date().toISOString() }) } : d)) : old
      );
    };

    const open = () => {
      if (stopped || source) return;
      const es = new EventSource(`${API_BASE_URL}/devices/stream`, { withCredentials: true });
      source = es;
      es.addEventListener("snapshot", (e) => {
        try {
          apply((JSON.parse((e as MessageEvent).data) as { states: Record<string, boolean> }).states);
        } catch {
          /* ignore a malformed message */
        }
      });
      es.addEventListener("status", (e) => {
        try {
          const { deviceId, online } = JSON.parse((e as MessageEvent).data) as { deviceId: string; online: boolean };
          apply({ [deviceId]: online });
        } catch {
          /* ignore a malformed message */
        }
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
      source?.close();
    };
  }, [enabled, client, queryKey]);
}
