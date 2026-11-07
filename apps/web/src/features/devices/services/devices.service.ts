import { apiClient } from "@/lib/api-client";

export type DeviceType = "REGISTRATION" | "ATTENDANCE" | "BOTH";
export type ConnectionMode = "PUSH" | "PULL";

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
  lastSyncAt?: string | null;
  lastSyncError?: string | null;
  isActive: boolean;
}

export interface DevicePayload {
  name: string;
  serialNumber: string;
  ipAddress: string;
  branchId: string;
  deviceType: DeviceType;
  connectionMode: ConnectionMode;
  port: number;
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
