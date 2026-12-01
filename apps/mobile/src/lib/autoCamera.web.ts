import type React from "react";
import type { AutoCameraProps } from "@/components/faceCamera";

/** The browser preview has no on-device face detection: the person presses the button. */
export function loadAutoCamera(): React.ComponentType<AutoCameraProps> | null {
  return null;
}
