import { apiClient } from "@/lib/api-client";

export type DeviceType = "REGISTRATION" | "ATTENDANCE" | "BOTH";
export type ConnectionMode = "PUSH" | "PULL";
/** Which machine family a PULL device is. */
export type DeviceBrand = "ZKTECO" | "TIMMY";

export interface DeviceItem {
  id: string;
  name: string;
  serialNumber: string;
  ipAddress: string | null;
  branchId: string;
  branchName: string;
  deviceType: DeviceType;
  lastSeenAt?: string | null;
  connectionMode: ConnectionMode;
  port: number;
  protocol?: string;
  hasDevicePassword?: boolean;
  /** People enrolled on the terminal with no employee become employees. */
  importUsers?: boolean;
  /** true / false while the server holds a live link to the device; null/undefined = unknown. */
  liveOnline?: boolean | null;
  lastSyncAt?: string | null;
  lastSyncError?: string | null;
  isActive: boolean;
}

export interface DevicePayload {
  name: string;
  serialNumber: string;
  ipAddress?: string;
  branchId: string;
  deviceType: DeviceType;
  connectionMode: ConnectionMode;
  brand: DeviceBrand;
  /** Web admin password of a Timmy device. On edit, empty keeps the saved one. */
  devicePassword: string;
  port: number;
  /** People enrolled on the terminal with no employee become employees (department Unassigned). */
  importUsers: boolean;
}

export const devicesApi = {
  getDevices() {
    return apiClient<DeviceItem[]>("/devices");
  },
  createDevice(data: DevicePayload) {
    return apiClient<{ message: string; device: DeviceItem; secret: string }>("/devices", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  updateDevice(id: string, data: Partial<DevicePayload>) {
    return apiClient<{ message: string; device: DeviceItem }>(`/devices/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },
  rotateSecret(id: string) {
    return apiClient<{ message: string; secret: string }>(`/devices/${id}/rotate-secret`, {
      method: "POST",
    });
  },
  deleteDevice(id: string) {
    return apiClient<{ message: string; id: string }>(`/devices/${id}`, {
      method: "DELETE",
    });
  },
};
