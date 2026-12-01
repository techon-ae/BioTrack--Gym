/** The camera for Expo Go and the browser: the person presses the button for each picture. */
import React, { useImperativeHandle, useRef } from "react";
import { StyleSheet } from "react-native";
import { CameraView } from "expo-camera";
import type { CameraHandle } from "./faceCamera";

export const ManualFaceCamera: React.FC<{ ref?: React.Ref<CameraHandle>; onReady: () => void; onError: () => void }> = ({ ref, onReady, onError }) => {
  const camera = useRef<CameraView>(null);
  useImperativeHandle(
    ref,
    () => ({
      take: async () => (camera.current ? (await camera.current.takePictureAsync({ quality: 0.8, shutterSound: false })).uri : null),
    }),
    []
  );
  return <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="front" animateShutter={false} onCameraReady={onReady} onMountError={onError} />;
};
