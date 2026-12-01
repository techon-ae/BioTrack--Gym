import React, { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform, View } from "react-native";
import * as Location from "expo-location";
import { SafeAreaView } from "react-native-safe-area-context";
import { MapPinOff } from "lucide-react-native";
import { locationBlock, type LocationBlock } from "@/lib/location";
import { useSession } from "@/lib/session";
import { colors } from "@/theme";
import { BrandLogo } from "./Logo";
import { Button, Card, Empty } from "./ui";

/** Location can be switched off from the phone's quick settings without leaving the app. */
const CHECK_MS = 3_000;

const TEXT: Record<LocationBlock, { title: string; description: string; action: string }> = {
  permission: { title: "Location is required", description: "BioTrack works only with location access. Allow it to continue.", action: "Allow location" },
  precise: { title: "Precise location is required", description: "Your phone gives BioTrack only an approximate location. Turn on precise location to continue.", action: "Use precise location" },
  services: {
    title: "Turn on location",
    description: Platform.OS === "ios" ? "Location is switched off. Turn it on in Settings, Privacy & Security, Location Services." : "Location is switched off on your phone. Turn it on to continue.",
    action: "Turn on location",
  },
};

/** A signed-in person cannot use the app until it may read a precise position. */
export const LocationGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { status, signOut } = useSession();
  const signedIn = status === "signedIn";
  // undefined: not checked yet.
  const [block, setBlock] = useState<LocationBlock | null | undefined>(undefined);

  const check = useCallback(async () => {
    const next = await locationBlock().catch((): LocationBlock => "permission");
    setBlock(next);
    return next;
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    // The phone's own question is shown at once to someone who was never asked.
    void (async () => {
      const permission = await Location.getForegroundPermissionsAsync();
      if (permission.status === "undetermined") await Location.requestForegroundPermissionsAsync();
    })()
      .catch(() => undefined)
      .then(check);
    const timer = setInterval(() => void check(), CHECK_MS);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [signedIn, check]);

  if (!signedIn || block === null) return <>{children}</>;

  const fix = async () => {
    if (block === "services") {
      // Android can switch it on from here; an iPhone only from its settings.
      if (Platform.OS === "android") await Location.enableNetworkProviderAsync();
      else await Linking.openSettings();
    } else {
      const permission = await Location.requestForegroundPermissionsAsync();
      // After a final refusal the phone no longer asks: only its settings can change it.
      if ((await check()) === "permission" && !permission.canAskAgain && Platform.OS !== "web") await Linking.openSettings();
    }
    await check();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.page, justifyContent: "center", padding: 24, gap: 24 }}>
      <View style={{ alignItems: "center" }}>
        <BrandLogo height={60} />
      </View>
      {block && (
        <Card>
          <Empty icon={MapPinOff} title={TEXT[block].title} description={TEXT[block].description} />
          {/* A person who closes the phone's own window stays here. */}
          <Button label={TEXT[block].action} onPress={() => void fix().catch(() => undefined)} />
          {Platform.OS !== "web" && <Button label="Open settings" variant="outline" onPress={() => void Linking.openSettings()} />}
          <Button label="Sign out" variant="ghost" onPress={() => void signOut()} />
        </Card>
      )}
    </SafeAreaView>
  );
};
