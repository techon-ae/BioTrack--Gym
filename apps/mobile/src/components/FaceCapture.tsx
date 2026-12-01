/** Takes the two pictures of a face check: looking straight, then with the head turned. */
import React, { useEffect, useRef, useState } from "react";
import { Linking, Modal, Platform, StyleSheet, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { SafeAreaView } from "react-native-safe-area-context";
import { Camera, ScanFace } from "lucide-react-native";
import { buzz } from "@/lib/feedback";
import { colors } from "@/theme";
import { Button, Notice, T } from "./ui";

const STEPS = [
  { title: "Look straight", hint: "Hold the phone at eye level, in good light, with your face inside the oval." },
  { title: "Turn your head", hint: "Turn your head clearly to one side. Keep your face inside the oval." },
] as const;

interface Props {
  visible: boolean;
  onCancel: () => void;
  onDone: (pictures: { selfie: string; turned: string }) => void;
}

export const FaceCapture: React.FC<Props> = ({ visible, onCancel, onDone }) => (
  <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
    {/* Mounted only while open, so the camera is off otherwise and each attempt starts again. */}
    {visible && <Capture onCancel={onCancel} onDone={onDone} />}
  </Modal>
);

const Capture: React.FC<Omit<Props, "visible">> = ({ onCancel, onDone }) => {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selfie, setSelfie] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const step = STEPS[selfie ? 1 : 0];

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  const take = async () => {
    if (!camera.current || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const picture = await camera.current.takePictureAsync({ quality: 0.8, shutterSound: false });
      buzz("success");
      if (!selfie) setSelfie(picture.uri);
      else onDone({ selfie, turned: picture.uri });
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
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="front" animateShutter={false} onCameraReady={() => setReady(true)} onMountError={() => setProblem("The camera could not be started.")} />
        <View pointerEvents="none" style={styles.guideBox}>
          <View style={[styles.guide, selfie !== null && { borderColor: colors.primaryBorder }]} />
        </View>
      </View>
      <View style={styles.panel}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <ScanFace size={20} color={colors.primary} />
          <T size={18} weight="semibold">
            {selfie ? "2 of 2" : "1 of 2"}: {step.title}
          </T>
        </View>
        <T size={13} color={colors.ink2} center>
          {step.hint}
        </T>
        <Notice message={problem} />
        <Button size="lg" icon={Camera} label="Take picture" loading={busy} disabled={!ready} onPress={() => void take()} />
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
