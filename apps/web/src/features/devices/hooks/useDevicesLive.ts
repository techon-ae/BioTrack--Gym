import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { API_BASE_URL } from "@/lib/api-client";
import { openLiveStream } from "@/lib/live-stream";
import type { DeviceItem } from "../services/devices.service";

/**
 * Online / Offline over Server-Sent Events: the server says the moment a device connects or drops,
 * and this hook writes it into the cached device list. The 10 s refetch in `useDevices` stays as the
 * backup, so the page still works if the stream cannot connect.
 */
export function useDevicesLive(enabled: boolean, queryKey: readonly unknown[]) {
  const client = useQueryClient();

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;

    const apply = (states: Record<string, boolean>) => {
      client.setQueryData<DeviceItem[]>(queryKey, (old) =>
        old ? old.map((d) => (d.id in states ? { ...d, liveOnline: states[d.id], ...(states[d.id] && { lastSeenAt: new Date().toISOString() }) } : d)) : old
      );
    };

    // Every connection starts with a snapshot, so nothing is missed while the tab was hidden.
    return openLiveStream(`${API_BASE_URL}/devices/stream`, {
      events: {
        snapshot: (data) => {
          try {
            apply((JSON.parse(data) as { states: Record<string, boolean> }).states);
          } catch {
            /* ignore a malformed message */
          }
        },
        status: (data) => {
          try {
            const { deviceId, online } = JSON.parse(data) as { deviceId: string; online: boolean };
            apply({ [deviceId]: online });
          } catch {
            /* ignore a malformed message */
          }
        },
      },
    });
  }, [enabled, client, queryKey]);
}
