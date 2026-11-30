/**
 * Where the person is compared with the branch's punching area, drawn without map tiles (no map
 * key or extra download): the office in the middle, the allowed circle, and a dot for the phone.
 */
import React from "react";
import { Linking, View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import { Navigation } from "lucide-react-native";
import { distanceMeters, formatDistance, type GeoPoint } from "@biometric/shared";
import { colors } from "@/theme";
import { Button, T } from "./ui";

const SIZE = 132;
const MID = SIZE / 2;

interface Props {
  office: GeoPoint;
  radiusM: number;
  position: (GeoPoint & { accuracyM: number | null }) | null;
  /** True while the area limits punching; false when the location is only recorded. */
  limited: boolean;
}

export const LocationDial: React.FC<Props> = ({ office, radiusM, position, limited }) => {
  const distance = position ? distanceMeters(office, position) : null;
  // The farther of the area's edge and the person fits inside the drawing.
  const scale = (MID - 8) / (Math.max(radiusM, distance ?? 0) * 1.15);
  const inside = distance !== null && distance <= radiusM;
  const tone = !limited ? colors.primary : inside ? colors.ok : colors.bad;

  let dot: { x: number; y: number } | null = null;
  if (position) {
    // Metres east and north of the office (accurate enough over a few kilometres).
    const east = (position.lng - office.lng) * 111_320 * Math.cos((office.lat * Math.PI) / 180);
    const north = (position.lat - office.lat) * 110_540;
    dot = { x: MID + east * scale, y: MID - north * scale };
  }

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14, alignSelf: "stretch" }}>
      <Svg width={SIZE} height={SIZE} accessibilityLabel="Your position compared with the office">
        <Circle cx={MID} cy={MID} r={MID - 2} fill={colors.rowHover} />
        <Circle cx={MID} cy={MID} r={radiusM * scale} fill={colors.primarySoft} stroke={colors.primary} strokeWidth={1.5} strokeDasharray="4 4" />
        {dot && <Line x1={MID} y1={MID} x2={dot.x} y2={dot.y} stroke={tone} strokeWidth={1.5} />}
        <Circle cx={MID} cy={MID} r={5} fill={colors.primary} />
        {dot && <Circle cx={dot.x} cy={dot.y} r={7} fill={tone} stroke="#fff" strokeWidth={2.5} />}
      </Svg>
      <View style={{ flex: 1, gap: 4 }}>
        {distance === null ? (
          <T size={13} color={colors.ink2}>
            Punching area: {formatDistance(radiusM)} around the office.
          </T>
        ) : (
          <>
            <T size={18} weight="semibold" color={tone}>
              {limited ? (inside ? "Inside the area" : "Outside the area") : formatDistance(distance)}
            </T>
            <T size={13} color={colors.ink2}>
              {formatDistance(distance)} from the office
              {position?.accuracyM != null ? `, accurate to ${formatDistance(position.accuracyM)}` : ""}.
            </T>
          </>
        )}
        <Button
          size="sm"
          variant="ghost"
          icon={Navigation}
          label="Open map"
          style={{ alignSelf: "flex-start", paddingHorizontal: 0 }}
          onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${office.lat},${office.lng}`)}
        />
      </View>
    </View>
  );
};
