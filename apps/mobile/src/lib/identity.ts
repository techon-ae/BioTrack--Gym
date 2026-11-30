import { Platform } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";

/**
 * Asks for the phone's fingerprint, face or passcode before a punch. This shows that someone who
 * can unlock this phone is holding it; it is not face recognition, and the server cannot check it.
 */
export async function confirmIdentity(prompt: string): Promise<void> {
  // The browser preview has nothing to ask with.
  if (Platform.OS === "web") return;
  if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) {
    throw new Error("Set a fingerprint, face or screen lock on this phone, then punch again.");
  }
  const result = await LocalAuthentication.authenticateAsync({ promptMessage: prompt });
  if (!result.success) throw new Error("Your identity was not confirmed, so nothing was recorded.");
}
