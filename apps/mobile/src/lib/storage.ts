import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

/**
 * Small values kept on the phone: in the Keychain / Android Keystore. The web build (used only for
 * development previews) has no secure store, so it keeps them in the browser.
 */
const web = Platform.OS === "web";

export const storage = {
  async get(key: string): Promise<string | null> {
    if (web) return globalThis.localStorage?.getItem(key) ?? null;
    return SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string | null): Promise<void> {
    if (web) {
      if (value === null) globalThis.localStorage?.removeItem(key);
      else globalThis.localStorage?.setItem(key, value);
      return;
    }
    if (value === null) await SecureStore.deleteItemAsync(key);
    else await SecureStore.setItemAsync(key, value);
  },
};

export const KEYS = {
  token: "biotrack.token",
  server: "biotrack.server",
  appLock: "biotrack.appLock",
} as const;
