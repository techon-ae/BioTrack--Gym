import { useQuery } from "@tanstack/react-query";
import { googleMaps, type MapView } from "@biometric/shared";
import { useDebounced } from "./useDebounced";

// With EXPO_PUBLIC_GOOGLE_MAPS_KEY the map is Google's. Without it, or when Google refuses, it is Esri's
// street map, or the tile server named by EXPO_PUBLIC_MAP_TILES (EXPO_PUBLIC_MAP_CREDIT: the line it asks to
// be shown). All show English names. Esri ties commercial use to an ArcGIS licence.
const GOOGLE_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY;
const TILES = process.env.EXPO_PUBLIC_MAP_TILES || "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";
const CREDIT = process.env.EXPO_PUBLIC_MAP_CREDIT || "Powered by Esri | Esri, HERE, Garmin, © OpenStreetMap contributors";
const HOUR_MS = 60 * 60 * 1000;

const google = GOOGLE_KEY ? googleMaps(GOOGLE_KEY, (url, init) => fetch(url, init)) : null;

/** Where the map pictures come from and the line to show with them. `tiles` is null while asking. */
export function useMapTiles(view: MapView): { tiles: string | null; credit: string } {
  const source = useQuery({ queryKey: ["map-tiles"], queryFn: () => google!.tiles(), enabled: google !== null, staleTime: HOUR_MS, retry: 1 });
  // Google's copyright line depends on the place on screen; asked once the map stops moving.
  const round = (n: number) => Math.round(n * 100) / 100;
  const settled = useDebounced(
    JSON.stringify({ zoom: view.zoom, north: round(view.north), south: round(view.south), east: round(view.east), west: round(view.west) }),
    600
  );
  const credit = useQuery({
    queryKey: ["map-credit", settled],
    queryFn: () => google!.credit(JSON.parse(settled) as MapView),
    enabled: Boolean(source.data),
    staleTime: HOUR_MS,
    retry: false,
  });

  if (!google || source.isError) return { tiles: TILES, credit: CREDIT };
  return { tiles: source.data ?? null, credit: ["Google Maps", credit.data].filter(Boolean).join(" | ") };
}
