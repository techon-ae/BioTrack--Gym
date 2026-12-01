import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { cn } from "@biometric/ui";
import { addMapTiles } from "./map-tiles";

const SINGLE_POINT_ZOOM = 17;

export type MarkerTone = "in" | "out" | "office";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  /** Short text inside the pin, such as initials. */
  label: string;
  tone: MarkerTone;
  /** Shown on hover. */
  title?: string;
}

export interface MapCircle {
  lat: number;
  lng: number;
  radiusM: number;
  /** "area": a branch's punching area. "accuracy": how precise a position is. */
  tone: "area" | "accuracy";
}

export interface MapLine {
  from: [number, number];
  to: [number, number];
}

const PIN: Record<MarkerTone, string> = { in: "#047857", out: "#14103a", office: "#2f6bff" };

/** The pin is built as elements, never as HTML text: labels come from names people typed. */
function pinIcon(marker: MapMarker, selected: boolean) {
  const size = selected ? 44 : 34;
  const pin = document.createElement("div");
  pin.textContent = marker.label;
  pin.style.cssText = `display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:${
    marker.tone === "office" ? "12px" : "50%"
  };background:${PIN[marker.tone]};color:#fff;font:600 ${selected ? 14 : 12}px Inter,sans-serif;border:3px solid #fff;box-shadow:0 ${
    selected ? "0 0 6px rgb(47 107 255 / 0.35), 0 " : ""
  }6px 16px rgb(17 17 20 / 0.35);`;
  return L.divIcon({ html: pin, className: "", iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
}

interface LocationMapProps {
  markers: MapMarker[];
  circles?: MapCircle[];
  lines?: MapLine[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Makes the map clickable to choose a point. */
  onPick?: (lat: number, lng: number) => void;
  /** Where to look when there is nothing to show. */
  fallback?: [number, number];
  label: string;
  className?: string;
}

export const LocationMap: React.FC<LocationMapProps> = ({ markers, circles = [], lines = [], selectedId, onSelect, onPick, fallback = [25.2048, 55.2708], label, className }) => {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef("");
  const handlers = useRef({ onSelect, onPick });
  handlers.current = { onSelect, onPick };

  useEffect(() => {
    const created = L.map(box.current!, { center: fallback, zoom: 11, scrollWheelZoom: true });
    const removeTiles = addMapTiles(created);
    layer.current = L.layerGroup().addTo(created);
    created.on("click", (e) => handlers.current.onPick?.(e.latlng.lat, e.latlng.lng));
    map.current = created;
    // The box may still be growing (a dialog opening): measure again when its size changes.
    const watcher = new ResizeObserver(() => created.invalidateSize());
    watcher.observe(box.current!);
    const settle = window.setTimeout(() => created.invalidateSize(), 250);
    return () => {
      window.clearTimeout(settle);
      watcher.disconnect();
      removeTiles();
      created.remove();
      map.current = null;
      fitted.current = "";
    };
    // The map is made once; later changes only redraw its contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = map.current;
    const group = layer.current;
    if (!view || !group) return;
    group.clearLayers();
    for (const c of circles) {
      L.circle([c.lat, c.lng], {
        radius: c.radiusM,
        color: c.tone === "area" ? PIN.office : "#12afff",
        weight: c.tone === "area" ? 2 : 1,
        dashArray: c.tone === "area" ? "6 6" : undefined,
        fillOpacity: c.tone === "area" ? 0.08 : 0.15,
        interactive: false,
      }).addTo(group);
    }
    for (const line of lines) L.polyline([line.from, line.to], { color: PIN.office, weight: 2, dashArray: "2 6", interactive: false }).addTo(group);
    for (const m of markers) {
      const selected = m.id === selectedId;
      const pin = L.marker([m.lat, m.lng], { icon: pinIcon(m, selected), zIndexOffset: selected ? 1000 : m.tone === "office" ? -100 : 0, alt: m.title ?? m.label }).addTo(group);
      if (m.title) {
        const text = document.createElement("span");
        text.textContent = m.title;
        pin.bindTooltip(text, { direction: "top", offset: [0, -18] });
      }
      pin.on("click", () => handlers.current.onSelect?.(m.id));
    }
  }, [markers, circles, lines, selectedId]);

  // Fit everything in when what is shown changes, not on every redraw or choice.
  const shape = markers.map((m) => `${m.id}:${m.lat},${m.lng}`).join("|") + circles.map((c) => `${c.lat},${c.lng},${c.radiusM}`).join("|");
  useEffect(() => {
    const view = map.current;
    if (!view || shape === fitted.current) return;
    // While choosing a point the person's own view stays put once it shows something.
    if (handlers.current.onPick && fitted.current) {
      fitted.current = shape;
      return;
    }
    fitted.current = shape;
    const points = L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number]));
    for (const c of circles) points.extend(L.latLng(c.lat, c.lng).toBounds(c.radiusM * 2));
    if (!points.isValid()) return;
    if (points.getNorthEast().equals(points.getSouthWest())) view.setView(points.getCenter(), SINGLE_POINT_ZOOM);
    else view.fitBounds(points, { padding: [40, 40], maxZoom: SINGLE_POINT_ZOOM });
  }, [shape, markers, circles]);

  useEffect(() => {
    const chosen = markers.find((m) => m.id === selectedId);
    if (chosen) map.current?.panTo([chosen.lat, chosen.lng]);
  }, [selectedId, markers]);

  // `isolate`: the map's own layers stay below menus and dialogs of the page.
  return <div ref={box} role="region" aria-label={label} className={cn("isolate h-80 w-full overflow-hidden rounded-2xl bg-panel", onPick && "cursor-crosshair", className)} />;
};
