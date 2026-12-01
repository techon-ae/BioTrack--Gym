/**
 * The arithmetic of a tiled web map (Web Mercator, 256 px tiles), for the phone app which draws its
 * own map. Pure functions, no drawing.
 */
import type { GeoPoint } from "./geo.ts";

export const TILE_SIZE = 256;
export const MIN_ZOOM = 2;
export const MAX_ZOOM = 18;

/** A place as pixels from the top left of the whole world at `zoom`. */
export function worldPixel(point: GeoPoint, zoom: number): { x: number; y: number } {
  const size = TILE_SIZE * 2 ** zoom;
  // The projection runs off to infinity at the poles.
  const lat = (Math.max(-85, Math.min(85, point.lat)) * Math.PI) / 180;
  return {
    x: ((point.lng + 180) / 360) * size,
    y: ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * size,
  };
}

/** The place at a pixel of the whole world at `zoom`: the opposite of `worldPixel`. */
export function geoOfPixel(x: number, y: number, zoom: number): GeoPoint {
  const size = TILE_SIZE * 2 ** zoom;
  return {
    lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI,
    lng: (x / size) * 360 - 180,
  };
}

/** How many metres one pixel covers at this latitude and zoom. */
export const metersPerPixel = (lat: number, zoom: number) => (156_543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

export interface MapArea extends GeoPoint {
  /** Metres around the point that must be visible too. */
  radiusM?: number;
}

/** The centre and the closest zoom at which every point (and its circle) fits in the box. */
export function fitMap(areas: readonly MapArea[], width: number, height: number, padding = 28): { center: GeoPoint; zoom: number } {
  if (areas.length === 0) return { center: { lat: 25.2048, lng: 55.2708 }, zoom: 11 };
  const lats: number[] = [];
  const lngs: number[] = [];
  for (const a of areas) {
    const dLat = (a.radiusM ?? 0) / 110_540;
    const dLng = (a.radiusM ?? 0) / (111_320 * Math.max(0.01, Math.cos((a.lat * Math.PI) / 180)));
    lats.push(a.lat - dLat, a.lat + dLat);
    lngs.push(a.lng - dLng, a.lng + dLng);
  }
  const south = Math.min(...lats);
  const north = Math.max(...lats);
  const west = Math.min(...lngs);
  const east = Math.max(...lngs);
  const center = { lat: (south + north) / 2, lng: (west + east) / 2 };
  const fits = (zoom: number) => {
    const topLeft = worldPixel({ lat: north, lng: west }, zoom);
    const bottomRight = worldPixel({ lat: south, lng: east }, zoom);
    return bottomRight.x - topLeft.x <= width - padding * 2 && bottomRight.y - topLeft.y <= height - padding * 2;
  };
  let zoom = MAX_ZOOM - 1;
  while (zoom > MIN_ZOOM && !fits(zoom)) zoom--;
  return { center, zoom };
}
