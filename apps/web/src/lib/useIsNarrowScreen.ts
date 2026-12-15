import { useEffect, useState } from "react";

const QUERY = "(max-width: 767px)";

/** True on a phone-width window (under 768 px), where the sidebar always shows as the icon rail. */
export function useIsNarrowScreen(): boolean {
  const [narrow, setNarrow] = useState(() => (typeof window === "undefined" ? false : window.matchMedia(QUERY).matches));
  useEffect(() => {
    const media = window.matchMedia(QUERY);
    const update = () => setNarrow(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return narrow;
}
