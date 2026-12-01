/**
 * A camera that finds the face on the phone and takes the picture by itself. Uses native code
 * (VisionCamera + ML Kit), so it exists only in the app's own build, not in Expo Go: load it
 * through `loadAutoCamera` (lib/autoCamera.ts), never import it directly.
 */
import React, { useImperativeHandle, useMemo, useRef } from "react";
import { StyleSheet } from "react-native";
import { CommonResolutions, useCameraDevice, usePhotoOutput } from "react-native-vision-camera";
import { Camera, type Face } from "react-native-vision-camera-face-detector";
import { autoCaptureAdvice, type FrameFace } from "@biometric/shared";
import type { AutoCameraProps } from "./faceCamera";

/** The pose must hold this long, so a picture is not taken mid-movement. */
const HOLD_MS = 500;

const AutoFaceCamera: React.FC<AutoCameraProps> = ({ ref, straightYaw, paused, onHint, onCapture, onError }) => {
  const device = useCameraDevice("front");
  const photo = usePhotoOutput({ targetResolution: CommonResolutions.HD_4_3, containerFormat: "jpeg", quality: 0.85 });
  const outputs = useMemo(() => [photo], [photo]);
  const readySince = useRef<number | null>(null);
  const taking = useRef(false);
  const lastYaw = useRef(0);

  // The newest callbacks, read by handlers that never change: a changed handler would restart the camera.
  const latest = useRef({ onHint, onCapture, onError });
  latest.current = { onHint, onCapture, onError };

  const handlers = useMemo(() => {
    const take = async () => {
      if (taking.current) return null;
      taking.current = true;
      try {
        const file = await photo.capturePhotoToFile({ enableShutterSound: false }, {});
        return file.filePath.startsWith("file://") ? file.filePath : `file://${file.filePath}`;
      } finally {
        taking.current = false;
        readySince.current = null;
      }
    };
    return {
      take,
      faces(found: Face[]) {
        const faces: FrameFace[] = found.map((f) => ({
          yaw: f.yawAngle,
          // The frame may be reported sideways, so the longer side of the box over the shorter of the frame.
          size: Math.max(f.bounds.width, f.bounds.height) / Math.max(1, Math.min(f.frameWidth, f.frameHeight)),
        }));
        if (faces.length === 1) lastYaw.current = faces[0].yaw;
        if (paused.current || taking.current) return;
        const advice = autoCaptureAdvice(faces, straightYaw.current);
        if (!advice.ready) {
          readySince.current = null;
          latest.current.onHint(advice.hint);
          return;
        }
        latest.current.onHint("Hold still.");
        readySince.current ??= Date.now();
        if (Date.now() - readySince.current < HOLD_MS) return;
        const yaw = faces[0].yaw;
        void take().then(
          (uri) => uri && latest.current.onCapture(uri, yaw),
          () => latest.current.onError()
        );
      },
      error: () => latest.current.onError(),
    };
  }, [photo, straightYaw, paused]);

  useImperativeHandle(ref, () => ({ take: handlers.take }), [handlers]);

  if (!device) return null;
  return (
    <Camera
      style={StyleSheet.absoluteFill}
      device={device}
      isActive
      cameraFacing="front"
      performanceMode="fast"
      minFaceSize={0.2}
      outputs={outputs}
      onFacesDetected={handlers.faces}
      onError={handlers.error}
    />
  );
};

// Re-rendering rebuilds the face detector, so the screen around it may change without touching it.
export default React.memo(AutoFaceCamera);
