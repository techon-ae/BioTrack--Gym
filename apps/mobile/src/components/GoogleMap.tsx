/**
 * The same pins, areas and line as TileMap, drawn by Google's Maps SDK. Import it only through
 * lib/nativeMap.ts. A key Google refuses shows an empty map: the SDK does not report it.
 */
import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import MapView, { Circle, Marker, PROVIDER_GOOGLE, Polyline, type Region } from "react-native-maps";
import { LocateFixed } from "lucide-react-native";
import { fitMap, geoOfPixel, worldPixel } from "@biometric/shared";
import { colors, shadow } from "@/theme";
import { T } from "./ui";
import type { MapPin, MapProps } from "./TileMap";

const GoogleMap: React.FC<MapProps> = ({ pins, rings = [], line, selectedId, onSelect, height = 240, label }) => {
  const map = useRef<MapView>(null);
  const [width, setWidth] = useState(0);

  // The view that shows every pin and area, worked out as TileMap does.
  const region = (): Region => {
    const { center, zoom } = fitMap([...pins, ...rings], width || 320, height);
    const middle = worldPixel(center, zoom);
    const northWest = geoOfPixel(middle.x - (width || 320) / 2, middle.y - height / 2, zoom);
    const southEast = geoOfPixel(middle.x + (width || 320) / 2, middle.y + height / 2, zoom);
    return {
      latitude: center.lat,
      longitude: center.lng,
      latitudeDelta: Math.abs(northWest.lat - southEast.lat),
      longitudeDelta: Math.abs(southEast.lng - northWest.lng),
    };
  };

  // Moved back when what is shown changes, not when the arrays are rebuilt.
  const shape = pins.map((p) => `${p.id}:${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|") + rings.map((r) => `${r.lat},${r.lng},${Math.round(r.radiusM)}`).join("|");
  useEffect(() => {
    map.current?.animateToRegion(region(), 300);
  }, [shape]);

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityLabel={label} style={[styles.map, { height }]}>
      {width > 0 && (
        <MapView
          ref={map}
          provider={PROVIDER_GOOGLE}
          style={StyleSheet.absoluteFill}
          initialRegion={region()}
          toolbarEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          zoomControlEnabled
        >
          {rings.map((r, i) => {
            const area = r.kind === "area";
            return (
              <Circle
                key={i}
                center={{ latitude: r.lat, longitude: r.lng }}
                radius={r.radiusM}
                fillColor={area ? "rgba(47,107,255,0.12)" : "rgba(18,175,255,0.18)"}
                strokeColor={area ? colors.primary : "#12afff"}
                strokeWidth={area ? 2 : 1}
              />
            );
          })}
          {line && (
            <Polyline coordinates={line.map((p) => ({ latitude: p.lat, longitude: p.lng }))} strokeColor={colors.primary} strokeWidth={2} lineDashPattern={[4, 8]} />
          )}
          {pins.map((p) => (
            // A new key when its look changes, so the picture of the pin is taken again.
            <Pin key={`${p.id}:${p.id === selectedId}:${p.color}:${p.label}`} pin={p} selected={p.id === selectedId} onSelect={onSelect} />
          ))}
        </MapView>
      )}
      <Pressable onPress={() => map.current?.animateToRegion(region(), 300)} accessibilityRole="button" accessibilityLabel="Show everything" style={styles.control}>
        <LocateFixed size={17} color={colors.ink} />
      </Pressable>
    </View>
  );
};

const Pin: React.FC<{ pin: MapPin; selected: boolean; onSelect?: (id: string) => void }> = ({ pin, selected, onSelect }) => {
  // Android keeps redrawing a custom pin while this is on, so it is switched off once drawn.
  const [drawing, setDrawing] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setDrawing(false), 600);
    return () => clearTimeout(timer);
  }, []);
  const size = selected ? 44 : 34;
  return (
    <Marker
      coordinate={{ latitude: pin.lat, longitude: pin.lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={selected ? 2 : 1}
      tracksViewChanges={drawing}
      onPress={onSelect && (() => onSelect(pin.id))}
      accessibilityLabel={`Pin ${pin.label}`}
    >
      <View style={[styles.pin, { width: size, height: size, borderRadius: size / 2, backgroundColor: pin.color }]}>
        <T size={selected ? 13 : 11} weight="bold" color="#fff">
          {pin.label}
        </T>
      </View>
    </Marker>
  );
};

export default GoogleMap;

const styles = StyleSheet.create({
  map: { alignSelf: "stretch", borderRadius: 18, overflow: "hidden", backgroundColor: "#dde2ee" },
  pin: { alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "#fff" },
  control: { position: "absolute", top: 8, right: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", ...shadow.card },
});
