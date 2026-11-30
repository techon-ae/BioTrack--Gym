import { Platform, Vibration } from "react-native";

/** A short buzz on Android. iOS only has one long vibration, so it stays quiet there. */
export function buzz(kind: "tap" | "success" | "error" = "tap") {
  if (Platform.OS !== "android") return;
  Vibration.vibrate(kind === "error" ? [0, 60, 80, 60] : kind === "success" ? 45 : 8);
}
