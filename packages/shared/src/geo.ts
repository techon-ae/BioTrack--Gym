/**
 * Web clock-in (punching from the app) rules. Pure functions, no database.
 *
 * A rule set says who may punch from the app: OFF, BRANCH_AREA (inside a circle around
 * their branch) or ANYWHERE (any place). Every app punch carries its position, so it can be
 * shown on a map. The server decides with its own clock; these functions only say whether the
 * place is allowed.
 */
import type { WebPunchMode } from "./enums.ts";

export interface GeoPoint {
  lat: number;
  lng: number;
}

/** What the phone reported. Accuracy is the radius of uncertainty in metres. */
export interface ReportedPosition extends GeoPoint {
  accuracyM: number;
}

/** The punching area of a branch: a centre and a radius, plus optional office network IPs. */
export interface BranchArea {
  lat: number | null;
  lng: number | null;
  radiusM: number;
  allowedIps: string[];
}

export const WEB_PUNCH_LABEL: Record<WebPunchMode, string> = {
  OFF: "Off",
  BRANCH_AREA: "Only at their branch",
  ANYWHERE: "Anywhere",
};

/** Smallest and largest branch radius an admin can set, in metres. */
export const GEOFENCE_MIN_M = 50;
export const GEOFENCE_MAX_M = 5000;
export const GEOFENCE_DEFAULT_M = 200;
/** "Anywhere" punches: the position must be at least this precise, so the saved place means something. */
export const MAX_PUNCH_ACCURACY_M = 150;
/** One web punch per person per this many seconds. */
export const WEB_PUNCH_GAP_SECONDS = 60;

const EARTH_RADIUS_M = 6_371_000;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Distance in metres between two points on the earth (haversine formula). */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type WebPunchRefusal =
  | "OFF"
  | "NO_LOCATION"
  | "BRANCH_NOT_SET"
  | "TOO_ROUGH"
  | "OUTSIDE_AREA"
  | "WRONG_NETWORK";

export type WebPunchDecision =
  | { ok: true; distanceM: number | null }
  | { ok: false; reason: WebPunchRefusal; message: string; distanceM: number | null };

const refuse = (reason: WebPunchRefusal, message: string, distanceM: number | null = null): WebPunchDecision => ({
  ok: false,
  reason,
  message,
  distanceM,
});

/**
 * Whether a web punch may be saved. Both modes need a position. BRANCH_AREA needs it inside the
 * branch circle and precise enough (accuracy no larger than the radius); ANYWHERE needs it within
 * MAX_PUNCH_ACCURACY_M. When the branch lists office IPs, the request must also come from one of
 * them (both modes except OFF).
 */
export function decideWebPunch(
  mode: WebPunchMode,
  area: BranchArea | null,
  position: ReportedPosition | null,
  ip: string | null
): WebPunchDecision {
  if (mode === "OFF") return refuse("OFF", "Punching from the app is not switched on for you. Use the machine, or ask HR.");

  const distanceM =
    position && area?.lat != null && area.lng != null
      ? Math.round(distanceMeters(position, { lat: area.lat, lng: area.lng }))
      : null;

  if (mode === "BRANCH_AREA" && (!area || area.lat == null || area.lng == null)) {
    return refuse("BRANCH_NOT_SET", "Your branch has no punching area yet. Ask HR to set the office location.");
  }
  if (!position) return refuse("NO_LOCATION", "Your location is needed to punch. Allow location access, then try again.");
  if (mode === "ANYWHERE" && position.accuracyM > MAX_PUNCH_ACCURACY_M) {
    return refuse(
      "TOO_ROUGH",
      `Your location is not clear enough (within ${Math.round(position.accuracyM)} m). Turn on GPS or move near a window, then try again.`,
      distanceM
    );
  }

  if (mode === "BRANCH_AREA" && area) {
    if (position.accuracyM > area.radiusM) {
      return refuse(
        "TOO_ROUGH",
        `Your location is not clear enough (within ${Math.round(position.accuracyM)} m). Turn on GPS or move near a window, then try again.`,
        distanceM
      );
    }
    if (distanceM !== null && distanceM > area.radiusM) {
      return refuse("OUTSIDE_AREA", `You are ${formatDistance(distanceM)} from the office. Punch within ${formatDistance(area.radiusM)}.`, distanceM);
    }
  }

  if (area && area.allowedIps.length > 0 && (!ip || !area.allowedIps.includes(normalizeIp(ip)))) {
    return refuse("WRONG_NETWORK", "Connect to the office network to punch from the app.", distanceM);
  }
  return { ok: true, distanceM };
}

/** "::ffff:10.0.0.5" (IPv4 seen through IPv6) becomes "10.0.0.5". */
export function normalizeIp(ip: string): string {
  return ip.startsWith("::ffff:") ? ip.slice(7) : ip;
}

/** 850 m, 1.2 km. */
export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}
