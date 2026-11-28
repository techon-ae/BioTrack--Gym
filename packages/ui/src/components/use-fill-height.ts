import * as React from "react";

/** The page area whose height tables fill. Put this attribute on an element that scrolls and has a fixed height. */
export const FILL_AREA_ATTRIBUTE = "data-fill-area";

/** A table never gets shorter than this; on a small screen the page scrolls instead. */
const MIN_HEIGHT = 352;

/** Height, with margins, of whatever sits below `node` on the way up to `area` (a note under a table). */
function heightBelow(node: HTMLElement, area: HTMLElement): number {
  let total = 0;
  for (let current = node; current !== area && current.parentElement; current = current.parentElement) {
    const { bottom } = current.getBoundingClientRect();
    let end = bottom;
    for (let next = current.nextElementSibling; next; next = next.nextElementSibling) {
      const box = next.getBoundingClientRect();
      // Only what is under it: something beside it (another column) takes no height from it.
      if (box.height > 0 && box.top >= bottom - 1) end = Math.max(end, box.bottom);
    }
    total += end - bottom;
  }
  return total;
}

/**
 * The most height the scrolling part of a card can take so that the whole card, with its footer, ends
 * at the bottom of the screen. Null outside a fill area (a dialog), where the stylesheet decides.
 */
export function useFillHeight(card: React.RefObject<HTMLElement | null>, body: React.RefObject<HTMLElement | null>): number | null {
  const [height, setHeight] = React.useState<number | null>(null);

  const measure = React.useCallback(() => {
    const outer = card.current;
    const inner = body.current;
    const area = outer?.closest<HTMLElement>(`[${FILL_AREA_ATTRIBUTE}]`);
    if (!outer || !inner || !area) return;
    const top = inner.getBoundingClientRect().top - area.getBoundingClientRect().top + area.scrollTop;
    const footer = outer.offsetHeight - inner.offsetHeight;
    const space = area.clientHeight - parseFloat(getComputedStyle(area).paddingBottom) - top - footer - heightBelow(outer, area);
    const next = Math.max(MIN_HEIGHT, Math.floor(space));
    setHeight((current) => (current === next ? current : next));
  }, [card, body]);

  // After every draw, since what is above the table may have changed with it.
  React.useLayoutEffect(measure);

  // And whenever the screen or something around the table changes size by itself.
  React.useEffect(() => {
    const outer = card.current;
    const area = outer?.closest<HTMLElement>(`[${FILL_AREA_ATTRIBUTE}]`);
    if (!outer || !area || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(area);
    for (const child of Array.from(area.children)) observer.observe(child);
    for (let node = outer.parentElement; node && node !== area; node = node.parentElement) observer.observe(node);
    return () => observer.disconnect();
  }, [card, measure]);

  return height;
}
