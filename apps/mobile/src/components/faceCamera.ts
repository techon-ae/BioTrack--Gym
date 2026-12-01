import type { Ref } from "react";

/** What the face check screen asks of a camera. */
export interface CameraHandle {
  /** Takes a picture now. Returns its address on the phone, or null when the camera is not ready. */
  take: () => Promise<string | null>;
}

export interface AutoCameraProps {
  ref?: Ref<CameraHandle>;
  /** The first picture's head angle once it is taken, else null. Read on every frame. */
  straightYaw: { current: number | null };
  /** While true no picture is taken by itself (the person is reading the next instruction). */
  paused: { current: boolean };
  onHint: (hint: string) => void;
  onCapture: (uri: string, yaw: number) => void;
  onError: () => void;
}
