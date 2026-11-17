import { useCallback, useState } from "react";
import type { ReportKind } from "@biometric/shared";

const KEY = "biometric-reports-meta";

interface Meta {
  favorites: ReportKind[];
  /** Report -> the last time it was opened (ISO). */
  visited: Partial<Record<ReportKind, string>>;
}

const read = (): Meta => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Meta>;
      return { favorites: parsed.favorites ?? [], visited: parsed.visited ?? {} };
    }
  } catch {
    // private window or blocked storage: start empty
  }
  return { favorites: [], visited: {} };
};

/** Starred reports and when each was last opened, kept in this browser. */
export function useReportsMeta() {
  const [meta, setMeta] = useState<Meta>(read);

  const save = useCallback((next: Meta) => {
    setMeta(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // not saved; it still works for this visit
    }
  }, []);

  const toggleFavorite = useCallback(
    (kind: ReportKind) =>
      save({
        ...meta,
        favorites: meta.favorites.includes(kind) ? meta.favorites.filter((k) => k !== kind) : [...meta.favorites, kind],
      }),
    [meta, save]
  );

  const markVisited = useCallback(
    (kind: ReportKind) => save({ ...meta, visited: { ...meta.visited, [kind]: new Date().toISOString() } }),
    [meta, save]
  );

  return { favorites: meta.favorites, visited: meta.visited, toggleFavorite, markVisited };
}
