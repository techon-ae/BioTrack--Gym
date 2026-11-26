/**
 * Time spans for "count every in and out": punches are paired in order (1st in, 2nd out,
 * 3rd in, ...) and only the time inside a pair is time at work. The key a person pressed on
 * the machine is not trusted, because many people never change it. Pure functions.
 */

/** A stretch of time as [start, end] in milliseconds, end after start. */
export type Span = [number, number];

/** Pairs sorted instants in order. An odd one out opens a stay that was never closed, and is left out. */
export function pairInstants(instants: readonly number[]): Span[] {
  const spans: Span[] = [];
  for (let k = 0; k + 1 < instants.length; k += 2) spans.push([instants[k], instants[k + 1]]);
  return spans;
}

/** The same time as sorted spans that do not overlap. */
export function mergeSpans(spans: readonly Span[]): Span[] {
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  const merged: Span[] = [];
  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

export const totalMs = (spans: readonly Span[]): number => spans.reduce((sum, [start, end]) => sum + (end - start), 0);

/** Time between one span and the next (`spans` merged) that falls inside `from` to `to`. */
export function gapMs(spans: readonly Span[], from: number, to: number): number {
  let total = 0;
  for (let k = 1; k < spans.length; k++) {
    total += Math.max(0, Math.min(spans[k][0], to) - Math.max(spans[k - 1][1], from));
  }
  return total;
}
