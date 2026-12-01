/**
 * Takes the picture of a face check, looking straight. In the app's own build the phone finds the
 * face and takes it by itself; in Expo Go the person presses a button.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Modal, Platform, StyleSheet, View } from "react-native";
import { useCameraPermissions } from "expo-camera";
import { SafeAreaView } from "react-native-safe-area-context";
import { Camera, ScanFace } from "lucide-react-native";
import { loadAutoCamera } from "@/lib/autoCamera";
import { buzz } from "@/lib/feedback";
import { colors } from "@/theme";
import type { CameraHandle } from "./faceCamera";
import { ManualFaceCamera } from "./ManualFaceCamera";
import { Button, Notice, T } from "./ui";

/** After this long without a picture, the button is offered as well. */
const OFFER_BUTTON_AFTER_MS = 12_000;

interface Props {
  visible: boolean;
  onCancel: () => void;
  onDone: (picture: string) => void;
}

export const FaceCapture: React.FC<Props> = ({ visible, onCancel, onDone }) => (
  <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
    {/* Mounted only while open, so the camera is off otherwise and each attempt starts again. */}
    {visible && <Capture onCancel={onCancel} onDone={onDone} />}
  </Modal>
);

const Capture: React.FC<Omit<Props, "visible">> = ({ onCancel, onDone }) => {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraHandle>(null);
  const [AutoCamera] = useState(loadAutoCamera);
  const [autoFailed, setAutoFailed] = useState(false);
  const [offerButton, setOfferButton] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const finished = useRef(false);
  const auto = AutoCamera !== null && !autoFailed;

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => setOfferButton(true), OFFER_BUTTON_AFTER_MS);
    return () => clearTimeout(timer);
  }, [auto]);

  /** The first picture ends the check; the camera may deliver another before it closes. */
  const keep = (uri: string) => {
    if (finished.current) return;
    finished.current = true;
    buzz("success");
    onDone(uri);
  };

  // The self-taking camera must get the same callbacks every time (see AutoFaceCamera).
  const keepRef = useRef(keep);
  keepRef.current = keep;
  const onCapture = useCallback((uri: string) => keepRef.current(uri), []);
  const onAutoError = useCallback(() => {
    setAutoFailed(true);
    setProblem("The face could not be detected automatically. Take the picture with the button.");
  }, []);

  const press = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const uri = await camera.current?.take();
      if (uri) keep(uri);
    } catch {
      setProblem("The picture could not be taken. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!permission?.granted) {
    return (
      <SafeAreaView style={[styles.page, { justifyContent: "center" }]}>
        <View style={styles.panel}>
          <T size={18} weight="semibold" center>
            Camera access needed
          </T>
          <T color={colors.ink2} center>
            BioTrack uses the camera only to check your face when you punch.
          </T>
          {permission && !permission.canAskAgain && Platform.OS !== "web" ? (
            <Button label="Open settings" onPress={() => void Linking.openSettings()} />
          ) : (
            <Button label="Allow camera" onPress={() => void requestPermission()} />
          )}
          <Button label="Cancel" variant="outline" onPress={onCancel} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.camera}>
        {auto ? (
          <AutoCamera ref={camera} onHint={setLive} onCapture={onCapture} onError={onAutoError} />
        ) : (
          <ManualFaceCamera ref={camera} onReady={() => setReady(true)} onError={() => setProblem("The camera could not be started.")} />
        )}
        <View pointerEvents="none" style={styles.guideBox}>
          <View style={styles.guide} />
        </View>
      </View>
      <View style={styles.panel}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <ScanFace size={20} color={colors.primary} />
          <T size={18} weight="semibold">
            Look at the camera
          </T>
        </View>
        <T size={13} color={colors.ink2} center>
          Hold the phone at eye level, in good light, with your face inside the oval.
        </T>
        {auto && (
          <T size={16} weight="semibold" color={colors.primary} center accessibilityLiveRegion="polite">
            {live ?? "Looking for your face."}
          </T>
        )}
        <Notice message={problem} />
        {(!auto || offerButton) && (
          <Button size="lg" icon={Camera} label="Take picture" loading={busy} disabled={!auto && !ready} onPress={() => void press()} />
        )}
        <Button label="Cancel" variant="ghost" onPress={onCancel} />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  camera: { flex: 1, margin: 16, borderRadius: 24, overflow: "hidden", backgroundColor: colors.brandInk },
  guideBox: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" },
  guide: { width: "68%", aspectRatio: 0.75, maxHeight: "88%", borderRadius: 999, borderWidth: 3, borderColor: "#fff", borderStyle: "dashed" },
  panel: { paddingHorizontal: 20, paddingBottom: 12, gap: 10 },
});
