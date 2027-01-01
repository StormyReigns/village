// The row of place cards under a map (docs/blocks/world.md, "The places under the map"): which card a swipe has stopped on.

/**
 * The card a row has come to rest on. In the middle of a long row that's the one in the middle of the screen. Near either end no card can reach
 * the middle, so the spot it's judged by slides along with the row: the first card at the start, the last at the end, and each in between has a
 * turn. Only a card at least half in view counts, when there is one: what's lit is brought wholly into view, and the row shouldn't run back for
 * one it had gone past. `middles`: each card's middle, in px from the row's own start. -1 with no cards.
 */
export function cardAt(middles: number[], scroll: number, seen: number, whole: number): number {
  const room = whole - seen;
  const spot = room > 0 ? scroll + (Math.min(room, Math.max(0, scroll)) / room) * seen : 0;
  const inView = (m: number) => m >= scroll && m <= scroll + seen, some = middles.some(inView);
  let best = -1;
  middles.forEach((m, i) => { if (some && !inView(m)) return; if (best < 0 || Math.abs(m - spot) < Math.abs(middles[best] - spot)) best = i; });
  return best;
}
