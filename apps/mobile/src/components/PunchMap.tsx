/** One place (a punch, or where the phone is now) beside the branch's punching area. */
import React from "react";
import { Linking, View } from "react-native";
import { Navigation } from "lucide-react-native";
import { distanceMeters, formatDistance } from "@biometric/shared";
import { colors } from "@/theme";
import { PlaceMap, type MapPin, type MapRing } from "./PlaceMap";
import { Button, T } from "./ui";

export interface Office {
  lat: number;
  lng: number;
  radiusM: number;
}

interface Props {
  place: { lat: number; lng: number; accuracyM: number | null; address?: string | null } | null;
  office: Office | null;
  /** Initials in the person's pin. */
  initials?: string;
  /** False when the area does not limit punching: then no "inside" or "outside" is said. */
  limited?: boolean;
  height?: number;
}

export const PunchMap: React.FC<Props> = ({ place, office, initials = "You", limited = true, height = 220 }) => {
  const distance = place && office ? distanceMeters(place, office) : null;
  const inside = distance !== null && office ? distance <= office.radiusM : null;
  const tone = !limited || inside === null ? colors.primary : inside ? colors.ok : colors.bad;

  const pins: MapPin[] = [];
  const rings: MapRing[] = [];
  if (office) {
    pins.push({ id: "office", lat: office.lat, lng: office.lng, label: "HQ", color: colors.primary });
    rings.push({ lat: office.lat, lng: office.lng, radiusM: office.radiusM, kind: "area" });
  }
  if (place) {
    pins.push({ id: "place", lat: place.lat, lng: place.lng, label: initials, color: tone });
    if (place.accuracyM !== null) rings.push({ lat: place.lat, lng: place.lng, radiusM: place.accuracyM, kind: "accuracy" });
  }
  if (pins.length === 0) return null;

  return (
    <View style={{ alignSelf: "stretch", gap: 8 }}>
      <PlaceMap label="Map of this place and the office" pins={pins} rings={rings} line={place && office ? [place, office] : null} selectedId="place" height={height} />
      {place && (
        <View style={{ gap: 2 }}>
          {limited && inside !== null && (
            <T size={15} weight="semibold" color={tone}>
              {inside ? "Inside the office area" : "Outside the office area"}
            </T>
          )}
          {place.address ? <T size={13}>{place.address}</T> : null}
          <T size={12} color={colors.ink2}>
            {[distance !== null ? `${formatDistance(distance)} from the office` : null, place.accuracyM !== null ? `accurate to ${formatDistance(place.accuracyM)}` : null]
              .filter(Boolean)
              .join(", ")}
          </T>
        </View>
      )}
      <Button
        size="sm"
        variant="ghost"
        icon={Navigation}
        label="Open in Google Maps"
        onPress={() => {
          const to = place ?? office!;
          void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${to.lat},${to.lng}`);
        }}
      />
    </View>
  );
};
