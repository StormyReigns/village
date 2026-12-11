// A ranked item's metal, so a list of weapons reads as a ladder even without pictures (the 2026-12-10
// reviews): E bronze, D iron, C steel, B silver, A gold, S pale gold with a violet sheen. Each is a
// two-stop gradient, light at the top left to darker at the bottom right, with the text color that
// reads on both ends (WCAG AA, 4.5:1 or more, checked in rank-colors.test.ts). Items without a rank
// get the neutral one, so the shelf uses one tile style.
//
// The app reads these as CSS variables (--metal-e-from ... in globals.css, the `metal` tile style);
// share pictures (og-card.tsx) can't read CSS, so they use the values here. The test keeps the two
// the same.

export interface Metal { name: string; from: string; to: string; ink: string }

export const METALS: Record<string, Metal> = {
  E: { name: 'bronze', from: '#a1633a', to: '#6b3d1f', ink: '#ffffff' },
  D: { name: 'iron', from: '#6c747e', to: '#4a5059', ink: '#ffffff' },
  C: { name: 'steel', from: '#57728c', to: '#344a62', ink: '#ffffff' },
  B: { name: 'silver', from: '#f2f4f7', to: '#b7bfc9', ink: '#15171c' },
  A: { name: 'gold', from: '#fbe39a', to: '#dba63a', ink: '#15171c' },
  S: { name: 'sheen', from: '#fff4c7', to: '#c8a8f5', ink: '#15171c' },
};

/** Items with no rank (Black Magic, materials...). */
export const NEUTRAL: Metal = { name: 'neutral', from: '#ffffff', to: '#e6e2da', ink: '#15171c' };

const key = (rank?: string) => rank?.trim().toUpperCase() ?? '';

/** Whether this is a letter on the ladder (E to S), not "Unlisted" or a number. */
export const isRank = (rank?: string) => Boolean(rank && METALS[key(rank)]);

/** A rank's metal, or the neutral one. */
export function metalOf(rank?: string): Metal {
  return METALS[key(rank)] ?? NEUTRAL;
}

/** The value for a tile's data-metal attribute (the `metal` style in globals.css picks the colors). */
export function metalKey(rank?: string): string {
  return isRank(rank) ? key(rank).toLowerCase() : 'n';
}

/** The gradient as CSS, for places that can't use the variables (share pictures). */
export const metalGradient = (m: Metal) => `linear-gradient(135deg, ${m.from}, ${m.to})`;

/** A rank's place on the ladder, E first (0) up to S (5); anything else after them all. */
export function rankStep(rank?: string) {
  const i = rank ? 'EDCBAS'.indexOf(key(rank)) : -1;
  return rank && rank.trim().length === 1 && i >= 0 ? i : 99;
}
