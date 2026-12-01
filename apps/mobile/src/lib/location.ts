import * as Location from "expo-location";

export interface Fix {
  lat: number;
  lng: number;
  /** Metres; null when the phone gives no figure. */
  accuracyM: number | null;
}

export class LocationProblem extends Error {
  constructor(message: string, readonly openSettings = false) {
    super(message);
  }
}

const FAKE = "A fake location app is on. Turn it off, then punch again.";

/** What stops the app from reading a precise position. */
export type LocationBlock = "permission" | "precise" | "services";

export async function locationBlock(): Promise<LocationBlock | null> {
  const permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted) return "permission";
  // An approximate position is a few kilometres wide: the server refuses a punch made with it.
  if (permission.android?.accuracy === "coarse" || permission.ios?.accuracy === "reduced") return "precise";
  if (!(await Location.hasServicesEnabledAsync())) return "services";
  return null;
}

/**
 * The best position within a short wait. The first reading of a phone is often rough: keep listening
 * until one is within `goodM`, or take the best one when the time is up.
 */
export function bestPosition({ goodM = 25, waitMs = 12_000, onProgress }: { goodM?: number; waitMs?: number; onProgress?: (fix: Fix) => void } = {}): Promise<Fix> {
  return new Promise((resolve, reject) => {
    let best: Fix | null = null;
    let watching: Location.LocationSubscription | null = null;
    let over = false;
    const finish = (problem?: Error) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      watching?.remove();
      if (problem) reject(problem);
      else if (best) resolve(best);
      else reject(new LocationProblem("Your location is taking too long. Move near a window and try again."));
    };
    const timer = setTimeout(() => finish(), waitMs);
    Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 500, distanceInterval: 0 }, (position) => {
      // Android marks positions made up by a fake-location app. The server cannot see this.
      if (position.mocked) return finish(new LocationProblem(FAKE));
      const fix = { lat: position.coords.latitude, lng: position.coords.longitude, accuracyM: position.coords.accuracy ?? null };
      if (!best || (fix.accuracyM ?? Infinity) <= (best.accuracyM ?? Infinity)) {
        best = fix;
        onProgress?.(fix);
      }
      if (fix.accuracyM !== null && fix.accuracyM <= goodM) finish();
    }).then(
      (subscription) => {
        if (over) subscription.remove();
        else watching = subscription;
      },
      () => finish(new LocationProblem("Could not read your location. Check location is on and try again."))
    );
  });
}

/** Where the phone is now, asking for permission when needed. */
export async function readPosition(options?: Parameters<typeof bestPosition>[0]): Promise<Fix> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new LocationProblem("Allow location access for BioTrack, then try again.", !permission.canAskAgain);
  if (!(await Location.hasServicesEnabledAsync())) throw new LocationProblem("Turn on location on your phone, then try again.");
  return bestPosition(options);
}

/** "Al Wasl Road, Jumeirah, Dubai" from the phone's own address book of places; null when it has none. */
export async function addressOf(fix: Fix): Promise<string | null> {
  try {
    const [place] = await Promise.race([
      Location.reverseGeocodeAsync({ latitude: fix.lat, longitude: fix.lng }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("slow")), 4000)),
    ]);
    if (!place) return null;
    const parts = [place.name, place.street, place.district, place.city ?? place.subregion, place.region].filter((p): p is string => Boolean(p));
    const text = parts.filter((p, i) => parts.indexOf(p) === i).join(", ");
    return text ? text.slice(0, 200) : null;
  } catch {
    // An address is a help to the reader: the punch goes ahead without it.
    return null;
  }
}
