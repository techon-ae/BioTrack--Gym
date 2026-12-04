import type React from "react";
import { Platform, TurboModuleRegistry } from "react-native";
import { isRunningInExpoGo } from "expo";
import type { MapProps } from "@/components/TileMap";

/**
 * The map drawn by Google's own SDK, or null when the tile map is to be used: no Google key, an app
 * build made before the SDK was added, or Expo Go on iOS (it cannot show Google there). Loaded only
 * when asked for, because merely importing it fails without the native code.
 */
export function loadNativeMap(): React.ComponentType<MapProps> | null {
  if (!process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY) return null;
  if (Platform.OS === "ios" && isRunningInExpoGo()) return null;
  if (!TurboModuleRegistry.get("RNMapsAirModule")) return null;
  // A require on purpose: an import would run everywhere.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require("@/components/GoogleMap") as { default: React.ComponentType<MapProps> }).default;
}
