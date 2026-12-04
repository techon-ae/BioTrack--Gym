import React, { useEffect, useState } from "react";
import { Animated, Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fingerprint, LocateFixed, MapPin } from "lucide-react-native";
import { APP_PUNCH_NAME, faceConsentText, formatDistance, isLeavingPunch, nearestCircle, type AllowedCircle, type AppPunchState, type FaceClockInfo, type PunchState, type WebPunchMode } from "@biometric/shared";
import { api, errorMessage } from "@/lib/api";
import { LocationProblem, addressOf, readPosition } from "@/lib/location";
import { buzz } from "@/lib/feedback";
import { PUNCH_STATE_LABEL, formatTime } from "@/lib/format";
import { confirmIdentity } from "@/lib/identity";
import { facePunchForm } from "@/lib/facePictures";
import { colors, gradients, shadow } from "@/theme";
import { FaceCapture } from "./FaceCapture";
import { PunchMap } from "./PunchMap";
import { PunchTypeSheet } from "./PunchTypeSheet";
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
  /** Every allowed place: the branch and its extra places. Older servers leave it out. */
  places?: AllowedCircle[];
  /** The company asks for a note with every punch. Older servers leave it out. */
  remarkRequired?: boolean;
  /** The likely next punch. */
  next: AppPunchState;
  /** Older servers leave it out. */
  face?: FaceClockInfo;
}

interface ClockResult {
  message: string;
  punchedAt: string;
  distanceM: number | null;
}

/** What the person picked before the punch is checked and saved. */
interface Choice {
  s: ClockStatus;
  state: AppPunchState;
  remark: string;
}

/** One window must finish closing before the next may open (iPhone). */
const SHEET_CLOSE_MS = 350;

/** Sending the picture and checking it takes longer than an ordinary request. */
const FACE_PUNCH_TIMEOUT_MS = 60_000;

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
  const punching = status.data !== undefined && status.data.mode !== "OFF";
  const office = punching ? status.data?.office : null;
  // Shows where the person stands. The app does not open without the permission (LocationGate).
  const position = useQuery({
    queryKey: ["position"],
    queryFn: async () => {
      const fix = await readPosition({ goodM: 30, waitMs: 8000 });
      return { ...fix, address: await addressOf(fix) };
    },
    enabled: punching,
    staleTime: 30_000,
    retry: false,
  });
  // The map shows the allowed place the person is at, or closest to.
  const places = punching ? (status.data?.places ?? []) : [];
  const nearest = position.data ? nearestCircle(position.data, places)?.circle : places[0];
  const area = nearest ?? (office && status.data ? { ...office, radiusM: status.data.radiusM } : null);
  /** What the punch is doing now, while it takes a moment. */
  const [progress, setProgress] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const punch = useMutation({
    mutationFn: async ({ state, remark, picture }: Choice & { picture?: string }) => {
      // The face check proves who is punching; without it, the phone's own unlock is asked for.
      if (!picture) await confirmIdentity(`Confirm it is you: ${APP_PUNCH_NAME[state]}`);
      // Every app punch says where it was made, as precisely as the phone can tell.
      setProgress("Finding your exact location");
      const here = await readPosition({ onProgress: (fix) => fix.accuracyM !== null && setProgress(`Finding your exact location, within ${formatDistance(fix.accuracyM)}`) });
      if (here.accuracyM === null) throw new LocationProblem("Your phone did not say how precise its location is. Turn on precise location and try again.");
      const address = await addressOf(here);
      client.setQueryData(["position"], { ...here, address });
      setProgress("Saving your punch");
      const body: Record<string, string | number> = { state, lat: here.lat, lng: here.lng, accuracyM: here.accuracyM };
      if (address) body.address = address;
      if (remark) body.remark = remark;
      if (!picture) return api<ClockResult>("/punches/mine/clock", { method: "POST", body });
      const upload = await facePunchForm(body, picture);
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
    onSettled: () => {
      setProgress(null);
      return Promise.all([["clock"], ["punches"], ["day"], ["attendance"]].map((queryKey) => client.invalidateQueries({ queryKey })));
    },
  });

  const locate = useMutation({
    mutationFn: async () => {
      const here = await readPosition({ goodM: 30, waitMs: 8000 });
      client.setQueryData(["position"], { ...here, address: await addressOf(here) });
    },
  });
  const [picking, setPicking] = useState<ClockStatus | null>(null);
  const [capturing, setCapturing] = useState<Choice | null>(null);
  const [asking, setAsking] = useState<Choice | null>(null);
  const agree = useMutation({
    mutationFn: (_: Choice) => api<FaceClockInfo>("/face/mine/consent", { method: "PUT", body: { agree: true } }),
    onSuccess: async (_, choice) => {
      setAsking(null);
      await client.invalidateQueries({ queryKey: ["clock"] });
      setCapturing(choice);
    },
  });
  const press = (s: ClockStatus) => {
    punch.reset();
    setDone(null);
    setPicking(s);
  };
  const choose = (choice: Choice) => {
    setPicking(null);
    setTimeout(() => {
      if (!choice.s.face?.required) punch.mutate(choice);
      else if (!choice.s.face.consented) setAsking(choice);
      else setCapturing(choice);
    }, SHEET_CLOSE_MS);
  };
  const problem = punch.error ?? locate.error ?? position.error;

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
            <PunchButton label="Punch" out={isLeavingPunch(s.next)} busy={punch.isPending} onPress={() => press(s)} />
          )}

          <PunchTypeSheet
            visible={picking !== null}
            suggested={s.next}
            remarkRequired={s.remarkRequired ?? false}
            timeZone={s.timeZone}
            onClose={() => setPicking(null)}
            onChoose={(state, remark) => picking && choose({ s: picking, state, remark })}
          />

          <FaceCapture
            visible={capturing !== null}
            onCancel={() => setCapturing(null)}
            onDone={(picture) => {
              const choice = capturing;
              setCapturing(null);
              if (choice) punch.mutate({ ...choice, picture });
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
            <Notice tone="info" message={progress} />
            <Notice tone="success" message={done} />
            <Notice message={problem ? errorMessage(problem) : null} />
            {Platform.OS !== "web" && problem instanceof LocationProblem && problem.openSettings && (
              <Button label="Open settings" variant="outline" onPress={() => void Linking.openSettings()} />
            )}
          </View>

          {s.mode !== "OFF" && (
            <>
              <PunchMap place={position.data ?? null} office={area} limited={s.mode === "BRANCH_AREA"} />
              {nearest?.name ? (
                <T size={12} color={colors.ink2}>
                  Nearest place: {nearest.name}
                </T>
              ) : null}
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
