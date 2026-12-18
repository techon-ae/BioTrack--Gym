import { apiClient } from "@/lib/api-client";
import type { CrudApi } from "@/features/gym-setup/hooks/useSetupList";
import type { AccessWindowInput, AntiPassbackSide, DeviceCommandKind } from "@biometric/shared";

export interface AreaItem {
  id: string;
  branchId: string;
  branchName: string;
  name: string;
  description: string | null;
  isActive: boolean;
  doorsCount: number;
  devicesCount: number;
}
export interface AreaInput {
  branchId: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface DoorItem {
  id: string;
  branchId: string;
  branchName: string;
  name: string;
  deviceId: string | null;
  deviceName: string | null;
  doorNo: number;
  areaId: string | null;
  areaName: string | null;
  antiPassback: AntiPassbackSide;
  accessTimezoneId: string | null;
  accessTimezoneName: string | null;
  isActive: boolean;
  plansCount: number;
}
export interface DoorInput {
  branchId: string;
  name: string;
  deviceId: string | null;
  doorNo: number;
  areaId: string | null;
  antiPassback: AntiPassbackSide;
  accessTimezoneId: string | null;
  isActive: boolean;
}

export interface AccessTimezoneItem {
  id: string;
  name: string;
  slot: number;
  windows: AccessWindowInput[];
  text: string;
  isActive: boolean;
  plansCount: number;
  doorsCount: number;
}
export interface AccessTimezoneInput {
  name: string;
  windows: AccessWindowInput[];
  isActive: boolean;
}

export interface DeviceCommandItem {
  id: string;
  kind: DeviceCommandKind;
  label: string;
  state: "PENDING" | "SENT" | "DONE" | "FAILED";
  result: string | null;
  requestedBy: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface CommandInput {
  kind: DeviceCommandKind;
  seconds?: number;
  memberId?: string;
  finger?: number;
  opcode?: number;
  dataHex?: string;
  line?: string;
  confirm?: boolean;
  licenseNumber?: string;
  licenseExpiresOn?: string;
}

export interface BatchResult {
  message: string;
  devices: { deviceId: string; name: string; ok: boolean; message: string }[];
}

export interface MemberAccessItem {
  deviceId: string;
  deviceName: string;
  allowed: boolean;
  reason: string;
  until: string | null;
  timezoneSlots: number[];
  applied: boolean;
}

const send = <T>(path: string, method: "POST" | "PUT" | "DELETE", body?: unknown) =>
  apiClient<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

function crud<Item, Input>(path: string): CrudApi<Item, Input> {
  return {
    list: () => apiClient<Item[]>(path),
    create: (input) => send<{ message: string }>(path, "POST", input),
    update: (id, input) => send<{ message: string }>(`${path}/${id}`, "PUT", input),
    remove: (id) => send<{ message: string }>(`${path}/${id}`, "DELETE"),
  };
}

export const areasApi = crud<AreaItem, AreaInput>("/areas");
export const doorsApi = {
  ...crud<DoorItem, DoorInput>("/doors"),
  open: (id: string, seconds: number) => send<{ message: string }>(`/doors/${id}/open`, "POST", { seconds }),
};
export const timezonesApi = {
  ...crud<AccessTimezoneItem, AccessTimezoneInput>("/access-timezones"),
  exportToDevices: (timezoneId?: string) => send<BatchResult>("/access-timezones/export", "POST", timezoneId ? { timezoneId } : {}),
};

export const deviceControlApi = {
  history: (deviceId: string) => apiClient<DeviceCommandItem[]>(`/devices/${deviceId}/commands`),
  run: (deviceId: string, input: CommandInput) => send<{ id: string; state: string; message: string }>(`/devices/${deviceId}/commands`, "POST", input),
  syncMembers: () => send<BatchResult>("/devices/sync-members", "POST", {}),
  settings: () => apiClient<{ followsPlan: boolean; graceDays: number }>("/access-control/settings"),
  saveSettings: (patch: { followsPlan?: boolean; graceDays?: number }) =>
    send<{ followsPlan: boolean; graceDays: number; message: string }>("/access-control/settings", "PUT", patch),
  memberAccess: (memberId: string) => apiClient<MemberAccessItem[]>(`/access-control/members/${memberId}`),
};
