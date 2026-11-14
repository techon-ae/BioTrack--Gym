import { useEffect, useState } from "react";

/** Re-renders the component every `ms`, so "seen 2 minutes ago" style checks stay true without new data. */
export function useNow(ms = 10_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}
