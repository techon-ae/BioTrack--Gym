import { useQuery } from "@tanstack/react-query";
import { useCrudList } from "@/features/gym-setup/hooks/useSetupList";
import {
  areasApi, doorsApi, timezonesApi, deviceControlApi,
  type AccessTimezoneInput, type AccessTimezoneItem, type AreaInput, type AreaItem, type DoorInput, type DoorItem,
} from "../services/access-control.service";

/** Every list of this feature sits under one key, so any save refreshes areas, doors and hours together. */
export const accessKeys = {
  all: ["access-control"] as const,
  areas: ["access-control", "areas"] as const,
  doors: ["access-control", "doors"] as const,
  timezones: ["access-control", "timezones"] as const,
  settings: ["access-control", "settings"] as const,
  history: (deviceId: string) => ["access-control", "history", deviceId] as const,
};

export const useAreas = (enabled = true) => useCrudList<AreaItem, AreaInput>(accessKeys.areas, accessKeys.all, areasApi, enabled);
export const useDoors = (enabled = true) => useCrudList<DoorItem, DoorInput>(accessKeys.doors, accessKeys.all, doorsApi, enabled);
export const useTimezones = (enabled = true) =>
  useCrudList<AccessTimezoneItem, AccessTimezoneInput>(accessKeys.timezones, accessKeys.all, timezonesApi, enabled);

export const useAccessSettings = (enabled = true) =>
  useQuery({ queryKey: accessKeys.settings, queryFn: deviceControlApi.settings, enabled });
