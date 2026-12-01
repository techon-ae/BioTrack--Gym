import L from "leaflet";
import { googleMaps } from "@biometric/shared";

// With VITE_GOOGLE_MAPS_KEY the map is Google's. Without it, or when Google refuses, it is Esri's street
// map, or the tile server named by VITE_MAP_TILES (VITE_MAP_CREDIT: the line it asks to be shown). All show
// English names. Esri ties commercial use to an ArcGIS licence.
const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined;
const TILES = import.meta.env.VITE_MAP_TILES || "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";
const CREDIT =
  import.meta.env.VITE_MAP_CREDIT ||
  'Powered by <a href="https://www.esri.com" target="_blank" rel="noreferrer">Esri</a> | Esri, HERE, Garmin, &copy; OpenStreetMap contributors';
const MAX_ZOOM = 19;

const google = GOOGLE_KEY ? googleMaps(GOOGLE_KEY, (url, init) => fetch(url, init)) : null;

/** The attribution box takes HTML; Google's line is shown as plain text. */
const asText = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Puts the map pictures and their credit line on a map. Returns what undoes it. */
export function addMapTiles(map: L.Map): () => void {
  let gone = false;
  const other = () => L.tileLayer(TILES, { maxZoom: MAX_ZOOM, attribution: CREDIT }).addTo(map);
  if (!google) {
    other();
    return () => {};
  }

  let shown = "";
  // Google's copyright line depends on the place on screen.
  const credit = () => {
    const bounds = map.getBounds();
    const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n));
    void google
      .credit({
        zoom: Math.round(map.getZoom()),
        north: clamp(bounds.getNorth(), 85),
        south: clamp(bounds.getSouth(), 85),
        east: clamp(bounds.getEast(), 179.999),
        west: clamp(bounds.getWest(), 179.999),
      })
      .then((text) => {
        if (gone || !text) return;
        if (shown) map.attributionControl.removeAttribution(shown);
        shown = asText(text);
        map.attributionControl.addAttribution(shown);
      })
      .catch((error: unknown) => console.warn(error));
  };

  google.tiles().then(
    (url) => {
      if (gone) return;
      L.tileLayer(url, { maxZoom: MAX_ZOOM, attribution: "Google Maps" }).addTo(map);
      map.on("moveend", credit);
      credit();
    },
    (error: unknown) => {
      console.warn(error);
      if (!gone) other();
    }
  );
  return () => {
    gone = true;
    map.off("moveend", credit);
  };
}
