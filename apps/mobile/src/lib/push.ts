/**
 * Phone notifications about requests. They need the app's own build (Expo Go on Android cannot
 * receive them), a project id from EAS and, on Android, Firebase. Where any of that is missing
 * this does nothing: the app works the same without notifications.
 */
import { Platform } from "react-native";
import Constants from "expo-constants";
import { isRunningInExpoGo, requireOptionalNativeModule } from "expo";
import { api } from "./api";

type Notifications = typeof import("expo-notifications");

/** The token this phone registered, to take back at sign-out. */
let registered: string | null = null;

function load(): Notifications | null {
  if (Platform.OS === "web" || isRunningInExpoGo()) return null;
  // A build made before notifications were added has no native part: merely importing fails there.
  if (!requireOptionalNativeModule("ExpoPushTokenManager")) return null;
  // A require on purpose: an import would run everywhere.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("expo-notifications") as Notifications;
}

/** Asks for permission and tells the server this phone's token. Quiet when it cannot. */
export async function registerPush(): Promise<void> {
  const notifications = load();
  const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ?? Constants.easConfig?.projectId;
  if (!notifications || !projectId) return;
  try {
    notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    if (Platform.OS === "android") {
      await notifications.setNotificationChannelAsync("default", { name: "Requests", importance: notifications.AndroidImportance.DEFAULT });
    }
    let permission = await notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) permission = await notifications.requestPermissionsAsync();
    if (!permission.granted) return;
    const { data } = await notifications.getExpoPushTokenAsync({ projectId });
    await api("/notifications/push-token", { method: "PUT", body: { token: data, platform: Platform.OS } });
    registered = data;
  } catch (error) {
    console.warn("Notifications are not set up:", error);
  }
}

/** Before signing out: this phone must not go on receiving this account's notifications. */
export async function unregisterPush(): Promise<void> {
  if (!registered) return;
  await api("/notifications/push-token", { method: "DELETE", body: { token: registered, platform: Platform.OS } }).catch(() => undefined);
  registered = null;
}

/** Calls `open` when a notification is tapped. Returns what stops listening. */
export function onPushTapped(open: (screen: "approvals" | "requests") => void): () => void {
  const notifications = load();
  if (!notifications) return () => {};
  const subscription = notifications.addNotificationResponseReceivedListener((response) => {
    const screen = response.notification.request.content.data?.screen;
    if (screen === "approvals" || screen === "requests") open(screen);
  });
  return () => subscription.remove();
}
