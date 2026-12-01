import { formatDistance, isLeavingPunch } from "@biometric/shared";
import type { MapCircle, MapLine, MapMarker } from "@/components/LocationMap";
import type { PunchItem } from "../services/punches.service";

export type LocatedPunch = PunchItem & { location: NonNullable<PunchItem["location"]> };

export const isLocated = (p: PunchItem): p is LocatedPunch => p.location !== null;

export const initials = (name: string | null) =>
  (name ?? "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

/** Whether the punch was inside the branch's punching area; null when the branch has none. */
export const insideArea = (p: LocatedPunch): boolean | null =>
  p.office && p.location.distanceM !== null ? p.location.distanceM <= p.office.radiusM : null;

export const STATE_LABEL: Record<string, string> = {
  CHECK_IN: "Clock in",
  CHECK_OUT: "Clock out",
  BREAK_OUT: "Break out",
  BREAK_IN: "Break in",
  OT_IN: "Overtime in",
  OT_OUT: "Overtime out",
  UNKNOWN: "Punch",
};

/** "120 m from the branch". */
export const distanceText = (p: LocatedPunch) => (p.location.distanceM === null ? null : `${formatDistance(p.location.distanceM)} from the branch`);

export const punchMarker = (p: LocatedPunch, time: string): MapMarker => ({
  id: String(p.id),
  lat: p.location.lat,
  lng: p.location.lng,
  label: initials(p.employeeName),
  tone: isLeavingPunch(p.state) ? "out" : "in",
  title: `${p.employeeName ?? "Unknown"}, ${time}`,
});

/** Each branch point and punching area once, however many punches belong to it. */
export function officeLayers(punches: LocatedPunch[]): { markers: MapMarker[]; circles: MapCircle[] } {
  const offices = new Map<string, { name: string; lat: number; lng: number; radiusM: number }>();
  for (const p of punches) if (p.office) offices.set(p.branchId ?? `${p.office.lat},${p.office.lng}`, { name: p.branchName ?? "Branch", ...p.office });
  return {
    markers: [...offices].map(([id, o]) => ({ id: `office:${id}`, lat: o.lat, lng: o.lng, label: initials(o.name), tone: "office", title: o.name })),
    circles: [...offices.values()].map((o) => ({ lat: o.lat, lng: o.lng, radiusM: o.radiusM, tone: "area" })),
  };
}

/** A dotted line from a punch to its branch. */
export const lineToOffice = (p: LocatedPunch): MapLine[] =>
  p.office ? [{ from: [p.location.lat, p.location.lng], to: [p.office.lat, p.office.lng] }] : [];
