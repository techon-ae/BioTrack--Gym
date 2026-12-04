import type React from "react";
import type { MapProps } from "@/components/TileMap";

/** The browser build always draws the tile map. */
export function loadNativeMap(): React.ComponentType<MapProps> | null {
  return null;
}
