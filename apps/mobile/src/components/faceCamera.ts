import type { Ref } from "react";

/** What the face check screen asks of a camera. */
export interface CameraHandle {
  /** Takes a picture now. Returns its address on the phone, or null when the camera is not ready. */
  take: () => Promise<string | null>;
}

export interface AutoCameraProps {
  ref?: Ref<CameraHandle>;
  onHint: (hint: string) => void;
  onCapture: (uri: string) => void;
  onError: () => void;
}
