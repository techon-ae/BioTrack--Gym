import type React from "react";
import { TurboModuleRegistry } from "react-native";
import { isRunningInExpoGo } from "expo";
import type { AutoCameraProps } from "@/components/faceCamera";

/**
 * The self-taking camera, or null where its native code is missing: Expo Go, and an app build made
 * before it was added. Loaded only when asked for, because merely importing it there fails.
 */
export function loadAutoCamera(): React.ComponentType<AutoCameraProps> | null {
  // The camera libraries are built on Nitro Modules: ask the phone whether it has them.
  if (isRunningInExpoGo() || !TurboModuleRegistry.get("NitroModules")) return null;
  // A require on purpose: an import would run everywhere.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require("@/components/AutoFaceCamera") as { default: React.ComponentType<AutoCameraProps> }).default;
}
