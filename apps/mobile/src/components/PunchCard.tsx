import React, { useEffect, useState } from "react";
import { Animated, Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Location from "expo-location";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fingerprint, LocateFixed, MapPin } from "lucide-react-native";
import { faceConsentText, formatDistance, type FaceClockInfo, type PunchState, type WebPunchMode } from "@biometric/shared";
import { api, errorMessage } from "@/lib/api";
import { buzz } from "@/lib/feedback";
import { PUNCH_STATE_LABEL, formatTime } from "@/lib/format";
import { confirmIdentity } from "@/lib/identity";
import { facePunchForm } from "@/lib/facePictures";
import { colors, gradients, shadow } from "@/theme";
import { FaceCapture } from "./FaceCapture";
import { LocationDial } from "./LocationDial";
import { Button, Card, Loaded, Notice, Sheet, T } from "./ui";

interface ClockStatus {
  mode: WebPunchMode;
  branchName: string;
  timeZone: string;
  areaReady: boolean;
  radiusM: number;
  /** The branch's punching point. Older servers leave it out. */
  office?: { lat: number; lng: number } | null;
  lastPunch: { at: string; state: PunchState; source: string } | null;
  next: "CHECK_IN" | "CHECK_OUT";
  /** Older servers leave it out. */
  face?: FaceClockInfo;
}

interface ClockResult {
  message: string;
  punchedAt: string;
  distanceM: number | null;
}

const LOCATION_WAIT_MS = 25_000;
/** Sending the pictures and checking them takes longer than an ordinary request. */
const FACE_PUNCH_TIMEOUT_MS = 60_000;

interface Pictures {
  selfie: string;
  turned: string;
}

class LocationProblem extends Error {
  constructor(message: string, readonly openSettings = false) {
    super(message);
  }
}

async function currentPosition() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const position = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new LocationProblem("Your location is taking too long. Move near a window and try again.")), LOCATION_WAIT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
  // Android marks positions made up by a fake-location app. The server cannot see this.
  if (position.mocked) throw new LocationProblem("A fake location app is on. Turn it off, then punch again.");
  return { lat: position.coords.latitude, lng: position.coords.longitude, accuracyM: position.coords.accuracy ?? null };
}

/** Where the phone is now. Required for "at their branch"; otherwise sent when it can be read. */
async function readPosition(required: boolean) {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      throw new LocationProblem("Allow location access for BioTrack, then try again.", !permission.canAskAgain);
    }
    if (!(await Location.hasServicesEnabledAsync())) throw new LocationProblem("Turn on location on your phone, then try again.");
    return await currentPosition();
  } catch (error) {
    if (error instanceof LocationProblem && (required || error.message.startsWith("A fake"))) throw error;
    if (required) throw new LocationProblem("Could not read your location. Check location is on and try again.");
    return null;
  }
}

/** The time now in the branch, ticking: the clock a punch is recorded against. */
const Clock: React.FC<{ timeZone: string }> = ({ timeZone }) => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <T size={38} weight="bold" center style={{ fontVariant: ["tabular-nums"] }}>
      {formatTime(now.toISOString(), timeZone)}
    </T>
  );
};

/** The big round button, with a ring that breathes while it is ready. */
const PunchButton: React.FC<{ label: string; out: boolean; busy: boolean; onPress: () => void }> = ({ label, out, busy, onPress }) => {
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: busy ? 900 : 1900, useNativeDriver: true }));
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [pulse, busy]);
  const ring = out ? colors.brandInk : colors.primary;
  return (
    <View style={styles.buttonBox}>
      <Animated.View
        style={[
          styles.ring,
          { backgroundColor: ring, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.28, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.28] }) }] },
        ]}
      />
      <Pressable
        onPress={onPress}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy }}
        style={({ pressed }) => [styles.button, shadow.glow, pressed && { transform: [{ scale: 0.95 }] }]}
      >
        <LinearGradient colors={out ? ["#3b2f8f", colors.brandInk] : gradients.button} style={[StyleSheet.absoluteFill, { borderRadius: 80 }]} />
        <View style={{ alignItems: "center", gap: 6 }}>
          <Fingerprint size={48} color="#fff" strokeWidth={1.6} />
          <T size={17} weight="semibold" color="#fff">
            {busy ? "Recording" : label}
          </T>
        </View>
      </Pressable>
    </View>
  );
};

/** Punching from the phone, on the server's rules and clock (GET/POST /punches/mine/clock). */
export const PunchCard: React.FC = () => {
  const client = useQueryClient();
  const status = useQuery({ queryKey: ["clock"], queryFn: () => api<ClockStatus>("/punches/mine/clock"), refetchInterval: 60_000 });
  const office = status.data?.mode !== "OFF" ? status.data?.office : null;
  // Shows where the person stands, without asking for the permission just by opening the app.
  const position = useQuery({
    queryKey: ["position"],
    queryFn: async () => ((await Location.getForegroundPermissionsAsync()).granted ? currentPosition() : null),
    enabled: Boolean(office),
    staleTime: 30_000,
    retry: false,
  });
  const [done, setDone] = useState<string | null>(null);

  const punch = useMutation({
    mutationFn: async ({ s, pictures }: { s: ClockStatus; pictures?: Pictures }) => {
      // The face check proves who is punching; without it, the phone's own unlock is asked for.
      if (!pictures) await confirmIdentity(s.next === "CHECK_IN" ? "Confirm it is you to clock in" : "Confirm it is you to clock out");
      const here = await readPosition(s.mode === "BRANCH_AREA");
      if (here) client.setQueryData(["position"], here);
      // Without an accuracy figure the position cannot be judged: leave it out.
      const body: Record<string, string | number> = { state: s.next };
      if (here && here.accuracyM !== null) Object.assign(body, { lat: here.lat, lng: here.lng, accuracyM: here.accuracyM });
      if (!pictures) return api<ClockResult>("/punches/mine/clock", { method: "POST", body });
      const upload = await facePunchForm(body, pictures);
      try {
        return await api<ClockResult>("/punches/mine/clock", { method: "POST", body: upload.form, timeoutMs: FACE_PUNCH_TIMEOUT_MS });
      } finally {
        upload.cleanUp();
      }
    },
    onMutate: () => setDone(null),
    onSuccess: (r, { s }) => {
      buzz("success");
      const where = r.distanceM !== null ? ` ${formatDistance(r.distanceM)} from the office.` : "";
      setDone(`${r.message} ${formatTime(r.punchedAt, s.timeZone)}.${where}`);
    },
    onError: () => buzz("error"),
    onSettled: () => Promise.all([["clock"], ["punches"], ["day"], ["attendance"]].map((queryKey) => client.invalidateQueries({ queryKey }))),
  });

  const locate = useMutation({
    mutationFn: async () => {
      const here = await readPosition(true);
      client.setQueryData(["position"], here);
    },
  });
  const [capturing, setCapturing] = useState<ClockStatus | null>(null);
  const [asking, setAsking] = useState<ClockStatus | null>(null);
  const agree = useMutation({
    mutationFn: (_: ClockStatus) => api<FaceClockInfo>("/face/mine/consent", { method: "PUT", body: { agree: true } }),
    onSuccess: async (_, s) => {
      setAsking(null);
      await client.invalidateQueries({ queryKey: ["clock"] });
      setCapturing(s);
    },
  });
  const press = (s: ClockStatus) => {
    punch.reset();
    setDone(null);
    if (!s.face?.required) punch.mutate({ s });
    else if (!s.face.consented) setAsking(s);
    else setCapturing(s);
  };
  const problem = punch.error ?? locate.error;

  return (
    <Loaded query={status}>
      {(s) => (
        <Card style={{ alignItems: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <MapPin size={15} color={colors.primary} />
            <T size={13} weight="medium" color={colors.ink2}>
              {s.branchName}
            </T>
          </View>
          <Clock timeZone={s.timeZone} />

          {s.mode === "OFF" ? (
            <Notice tone="info" message="Punching from the app is not switched on for you. Use the machine, or ask HR." />
          ) : s.face?.required && !s.face.available ? (
            <Notice tone="warning" message="The face check is not available right now. Use the machine, or ask HR." />
          ) : s.face?.required && !s.face.hasPhoto ? (
            <Notice tone="warning" message="You have no photo on file for the face check. Ask HR to upload one." />
          ) : (
            <PunchButton label={s.next === "CHECK_IN" ? "Clock in" : "Clock out"} out={s.next === "CHECK_OUT"} busy={punch.isPending} onPress={() => press(s)} />
          )}

          <FaceCapture
            visible={capturing !== null}
            onCancel={() => setCapturing(null)}
            onDone={(pictures) => {
              const status = capturing;
              setCapturing(null);
              if (status) punch.mutate({ s: status, pictures });
            }}
          />
          <Sheet visible={asking !== null} title="Face check" onClose={() => setAsking(null)}>
            <T color={colors.ink2}>{faceConsentText(s.face?.selfieDays ?? 30)}</T>
            <Notice message={agree.error ? errorMessage(agree.error) : null} />
            <Button label="I agree" loading={agree.isPending} onPress={() => asking && agree.mutate(asking)} />
            <Button label="Not now" variant="outline" onPress={() => setAsking(null)} />
          </Sheet>

          <T size={13} color={colors.ink2} center>
            {s.lastPunch ? `Last: ${PUNCH_STATE_LABEL[s.lastPunch.state].toLowerCase()} at ${formatTime(s.lastPunch.at, s.timeZone)}` : "No punches yet today"}
          </T>

          <View style={{ alignSelf: "stretch", gap: 10 }}>
            <Notice tone="success" message={done} />
            <Notice message={problem ? errorMessage(problem) : null} />
            {Platform.OS !== "web" && problem instanceof LocationProblem && problem.openSettings && (
              <Button label="Open settings" variant="outline" onPress={() => void Linking.openSettings()} />
            )}
          </View>

          {s.mode !== "OFF" && office && (
            <>
              <LocationDial office={office} radiusM={s.radiusM} position={position.data ?? null} limited={s.mode === "BRANCH_AREA"} />
              <Button size="sm" variant="outline" icon={LocateFixed} label="Check my location" loading={locate.isPending || position.isFetching} onPress={() => locate.mutate()} />
            </>
          )}
          {s.mode === "BRANCH_AREA" && !s.areaReady && <Notice tone="warning" message="Your branch has no punching area yet. Ask HR to set it." />}
        </Card>
      )}
    </Loaded>
  );
};

const styles = StyleSheet.create({
  buttonBox: { width: 200, height: 200, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", width: 160, height: 160, borderRadius: 80 },
  button: { width: 160, height: 160, borderRadius: 80, alignItems: "center", justifyContent: "center" },
});
