import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppState, Modal, Platform, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { SafeAreaView } from "react-native-safe-area-context";
import { Fingerprint } from "lucide-react-native";
import { KEYS, storage } from "@/lib/storage";
import { useSession } from "@/lib/session";
import { colors } from "@/theme";
import { BrandLogo } from "./Logo";
import { Button, T } from "./ui";

/** Locks again after this long in the background. */
const GRACE_MS = 30_000;

interface Lock {
  /** The phone has a fingerprint, face or screen lock to ask for. */
  available: boolean;
  enabled: boolean;
  /** Asks the person to prove it is them first. Returns a problem, or null when saved. */
  setEnabled: (on: boolean) => Promise<string | null>;
}

const LockContext = createContext<Lock>({ available: false, enabled: false, setEnabled: async () => null });
export const useAppLock = () => useContext(LockContext);

const prove = async (promptMessage: string) => (await LocalAuthentication.authenticateAsync({ promptMessage })).success;

/**
 * Optional lock on this phone: the app asks for the phone's own fingerprint, face or passcode
 * when opened. Nothing biometric is read or stored by the app.
 */
export const AppLock: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { status, signOut } = useSession();
  const [available, setAvailable] = useState(false);
  const [enabled, setOn] = useState<boolean | null>(null);
  const [locked, setLocked] = useState(true);
  const leftAt = useRef<number | null>(null);
  const asking = useRef(false);
  const signedIn = status === "signedIn";

  useEffect(() => {
    void (async () => {
      if (Platform.OS !== "web") {
        setAvailable((await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE);
      }
      const saved = (await storage.get(KEYS.appLock)) === "1";
      setOn(saved);
      if (!saved) setLocked(false);
    })().catch(() => setOn(false));
  }, []);

  // Signing in with the password just now is proof enough; signing out ends the choice.
  const previous = useRef(status);
  useEffect(() => {
    if (previous.current === "signedOut" && signedIn) setLocked(false);
    if (previous.current === "signedIn" && status === "signedOut") {
      setOn(false);
      setLocked(false);
      void storage.set(KEYS.appLock, null);
    }
    previous.current = status;
  }, [status, signedIn]);

  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      if (await prove("Unlock BioTrack")) setLocked(false);
    } finally {
      asking.current = false;
    }
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      // The phone's own unlock window also moves the app out of "active".
      if (asking.current) return;
      if (state === "background") leftAt.current = Date.now();
      if (state === "active" && leftAt.current !== null) {
        if (enabled && Date.now() - leftAt.current > GRACE_MS) setLocked(true);
        leftAt.current = null;
      }
    });
    return () => sub.remove();
  }, [enabled]);

  // Covered while the choice is still being read too, so nothing shows before a lock appears.
  const show = signedIn && enabled !== false && locked;
  const ask = show && enabled === true;
  useEffect(() => {
    if (ask) void unlock();
  }, [ask, unlock]);

  const setEnabled = useCallback(async (on: boolean) => {
    asking.current = true;
    try {
      if (!(await prove(on ? "Turn on app lock" : "Turn off app lock"))) return "The change was not confirmed.";
    } finally {
      asking.current = false;
    }
    await storage.set(KEYS.appLock, on ? "1" : null);
    setLocked(false);
    setOn(on);
    return null;
  }, []);

  return (
    <LockContext.Provider value={{ available, enabled: enabled === true, setEnabled }}>
      {children}
      <Modal visible={show} animationType="fade" onRequestClose={() => undefined}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.page, justifyContent: "center", padding: 24 }}>
          <View style={{ alignItems: "center", gap: 20 }}>
            <BrandLogo height={60} />
            <T color={colors.ink2} center>
              BioTrack is locked.
            </T>
            <Button label="Unlock" icon={Fingerprint} size="lg" onPress={() => void unlock()} style={{ alignSelf: "stretch" }} />
            <Button label="Sign out" variant="ghost" onPress={() => void signOut()} />
          </View>
        </SafeAreaView>
      </Modal>
    </LockContext.Provider>
  );
};
