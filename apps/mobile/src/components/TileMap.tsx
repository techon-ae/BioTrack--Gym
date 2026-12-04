/**
 * A map drawn from picture tiles (lib/mapTiles.ts), with no map library: it works in Expo Go and in the
 * app's own build. Screens use PlaceMap, which prefers Google's own map. Drag to move, use the buttons to zoom, tap a pin to choose it.
 */
import React, { useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, View, Image } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import { LocateFixed, Minus, Plus } from "lucide-react-native";
import { MAX_ZOOM, MIN_ZOOM, TILE_SIZE, fitMap, geoOfPixel, metersPerPixel, worldPixel, type GeoPoint } from "@biometric/shared";
import { buzz } from "@/lib/feedback";
import { useMapTiles } from "@/lib/mapTiles";
import { colors, shadow } from "@/theme";
import { T } from "./ui";

export interface MapPin extends GeoPoint {
  id: string;
  /** Short text inside the pin, such as initials. */
  label: string;
  color: string;
}

export interface MapRing extends GeoPoint {
  radiusM: number;
  /** "area": a punching area. "accuracy": how precise a position is. */
  kind: "area" | "accuracy";
}

export interface MapProps {
  pins: MapPin[];
  rings?: MapRing[];
  /** A dotted line between two places. */
  line?: [GeoPoint, GeoPoint] | null;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  height?: number;
  label: string;
}

export const TileMap: React.FC<MapProps> = ({ pins, rings = [], line, selectedId, onSelect, height = 240, label }) => {
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [zoomBy, setZoomBy] = useState(0);
  const start = useRef({ x: 0, y: 0 });
  const current = useRef(drag);
  current.current = drag;

  // What is shown decides the view; moving around starts again when that changes.
  const shape = pins.map((p) => `${p.id}:${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|") + rings.map((r) => `${r.lat},${r.lng},${Math.round(r.radiusM)}`).join("|");
  const [seen, setSeen] = useState(shape);
  if (seen !== shape) {
    setSeen(shape);
    setDrag({ x: 0, y: 0 });
    setZoomBy(0);
  }

  const [pan] = useState(() =>
    PanResponder.create({
      // A tap goes to the pin under the finger; only a real drag moves the map.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        start.current = current.current;
      },
      onPanResponderMove: (_, g) => setDrag({ x: start.current.x + g.dx, y: start.current.y + g.dy }),
    })
  );

  // Refitted only when what is shown changes (`shape`), not when the arrays are rebuilt.
  const fitted = useMemo(() => fitMap([...pins, ...rings], width || 320, height), [shape, width, height]);
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, fitted.zoom + zoomBy));
  const middle = worldPixel(fitted.center, zoom);
  const left = middle.x - width / 2 - drag.x;
  const top = middle.y - height / 2 - drag.y;
  const at = (p: GeoPoint) => {
    const w = worldPixel(p, zoom);
    return { x: w.x - left, y: w.y - top };
  };

  const northWest = geoOfPixel(left, top, zoom);
  const southEast = geoOfPixel(left + (width || 320), top + height, zoom);
  const source = useMapTiles({ zoom, north: northWest.lat, west: northWest.lng, south: southEast.lat, east: southEast.lng });

  const tiles: { key: string; uri: string; x: number; y: number }[] = [];
  const count = 2 ** zoom;
  if (width > 0 && source.tiles) {
    for (let tx = Math.floor(left / TILE_SIZE); tx * TILE_SIZE < left + width; tx++) {
      for (let ty = Math.floor(top / TILE_SIZE); ty * TILE_SIZE < top + height; ty++) {
        if (ty < 0 || ty >= count) continue;
        const wrapped = ((tx % count) + count) % count;
        tiles.push({
          key: `${zoom}/${tx}/${ty}`,
          uri: source.tiles.replace("{z}", String(zoom)).replace("{x}", String(wrapped)).replace("{y}", String(ty)),
          x: tx * TILE_SIZE - left,
          y: ty * TILE_SIZE - top,
        });
      }
    }
  }

  const zoomTo = (step: number) => {
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom + step));
    if (next === zoom) return;
    buzz();
    // The same place stays in the middle.
    const factor = 2 ** (next - zoom);
    setDrag((d) => ({ x: d.x * factor, y: d.y * factor }));
    setZoomBy(next - fitted.zoom);
  };

  return (
    <View
      {...pan.panHandlers}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityLabel={label}
      style={[styles.map, { height }]}
    >
      {tiles.map((tile) => (
        <Image
          key={tile.key}
          // The tile service asks every app to name itself.
          source={{ uri: tile.uri, headers: { "User-Agent": "BioTrack/1.0" } }}
          style={{ position: "absolute", left: tile.x, top: tile.y, width: TILE_SIZE, height: TILE_SIZE }}
          fadeDuration={150}
        />
      ))}
      {width > 0 && (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
          {rings.map((r, i) => {
            const c = at(r);
            const area = r.kind === "area";
            return (
              <Circle
                key={i}
                cx={c.x}
                cy={c.y}
                r={r.radiusM / metersPerPixel(r.lat, zoom)}
                fill={area ? "rgba(47,107,255,0.12)" : "rgba(18,175,255,0.18)"}
                stroke={area ? colors.primary : "#12afff"}
                strokeWidth={area ? 2 : 1}
                strokeDasharray={area ? "6 6" : undefined}
              />
            );
          })}
          {line && <Line x1={at(line[0]).x} y1={at(line[0]).y} x2={at(line[1]).x} y2={at(line[1]).y} stroke={colors.primary} strokeWidth={2} strokeDasharray="2 6" />}
        </Svg>
      )}
      {width > 0 &&
        // The chosen pin is drawn last, on top.
        [...pins]
          .sort((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId))
          .map((p) => {
            const c = at(p);
            const size = p.id === selectedId ? 44 : 34;
            return (
              <Pressable
                key={p.id}
                onPress={onSelect && (() => onSelect(p.id))}
                accessibilityRole={onSelect ? "button" : undefined}
                accessibilityLabel={`Pin ${p.label}`}
                style={[styles.pin, { width: size, height: size, borderRadius: size / 2, left: c.x - size / 2, top: c.y - size / 2, backgroundColor: p.color }]}
              >
                <T size={p.id === selectedId ? 13 : 11} weight="bold" color="#fff">
                  {p.label}
                </T>
              </Pressable>
            );
          })}
      <View style={styles.controls}>
        <Control icon={Plus} label="Zoom in" onPress={() => zoomTo(1)} />
        <Control icon={Minus} label="Zoom out" onPress={() => zoomTo(-1)} />
        <Control
          icon={LocateFixed}
          label="Show everything"
          onPress={() => {
            setDrag({ x: 0, y: 0 });
            setZoomBy(0);
          }}
        />
      </View>
      <View style={styles.credit}>
        <T size={8} color={colors.ink2}>
          {source.credit}
        </T>
      </View>
    </View>
  );
};

const Control: React.FC<{ icon: typeof Plus; label: string; onPress: () => void }> = ({ icon: Icon, label, onPress }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.control}>
    <Icon size={17} color={colors.ink} />
  </Pressable>
);

const styles = StyleSheet.create({
  map: { alignSelf: "stretch", borderRadius: 18, overflow: "hidden", backgroundColor: "#dde2ee" },
  pin: { position: "absolute", alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "#fff", ...shadow.float },
  controls: { position: "absolute", top: 8, right: 8, gap: 6 },
  control: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", ...shadow.card },
  credit: { position: "absolute", right: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: "rgba(255,255,255,0.8)", borderTopLeftRadius: 8 },
});
