import { useEffect, useState } from "react";

/** The value once it has stopped changing, so a search does not ask the server on every letter. */
export function useDebounced<V>(value: V, ms = 350): V {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
