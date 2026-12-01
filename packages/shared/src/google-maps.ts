/**
 * Google's Map Tiles API for maps drawn by our own code (Leaflet on the web, TileMap on the phone).
 * It needs a key with billing and a "session" asked for first. The network is passed in, so this has
 * no browser or Node dependency.
 */

/** The little of `fetch` that is used. */
export type MapFetch = (
  url: string,
  init?: { method: string; headers: Record<string, string>; body: string }
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export interface MapView {
  zoom: number;
  north: number;
  south: number;
  east: number;
  west: number;
}

const HOST = "https://tile.googleapis.com";
/** Names on the map are English; the region decides how disputed places are drawn. */
const SESSION = { mapType: "roadmap", language: "en-US", region: "AE" };
/** A session lasts about two weeks: a new one is asked for this long before it ends. */
const RENEW_BEFORE_MS = 24 * 60 * 60 * 1000;

export function googleMaps(key: string, request: MapFetch, now: () => number = Date.now) {
  let current: { value: Promise<string>; until: number } | null = null;
  const k = encodeURIComponent(key);

  const session = (): Promise<string> => {
    if (current && now() < current.until) return current.value;
    // Kept while it is being asked for, so maps opened together share one.
    const entry = { value: Promise.resolve(""), until: Number.POSITIVE_INFINITY };
    entry.value = (async () => {
      const response = await request(`${HOST}/v1/createSession?key=${k}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(SESSION),
      });
      if (!response.ok) throw new Error(`Google Maps refused the key (${response.status}).`);
      const answer = (await response.json()) as { session?: string; expiry?: string };
      if (!answer.session) throw new Error("Google Maps gave no session.");
      // `expiry` is seconds since 1970, as text.
      const ends = Number(answer.expiry) * 1000;
      entry.until = Number.isFinite(ends) && ends > 0 ? ends - RENEW_BEFORE_MS : now() + RENEW_BEFORE_MS;
      return answer.session;
    })().catch((error: unknown) => {
      // A failure is not kept: the next map tries again.
      if (current === entry) current = null;
      throw error;
    });
    current = entry;
    return entry.value;
  };

  return {
    /** The address pattern of the map pictures, with a session that is still good. */
    async tiles(): Promise<string> {
      return `${HOST}/v1/2dtiles/{z}/{x}/{y}?session=${encodeURIComponent(await session())}&key=${k}`;
    },
    /** The copyright line Google requires under what is on screen. */
    async credit(view: MapView): Promise<string> {
      const s = encodeURIComponent(await session());
      const box = `zoom=${view.zoom}&north=${view.north}&south=${view.south}&east=${view.east}&west=${view.west}`;
      const response = await request(`${HOST}/tile/v1/viewport?session=${s}&key=${k}&${box}`);
      if (!response.ok) throw new Error(`Google Maps copyright failed (${response.status}).`);
      return ((await response.json()) as { copyright?: string }).copyright ?? "";
    },
  };
}
