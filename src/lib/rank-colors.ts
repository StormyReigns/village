// A ranked item's color, bronze for E up to gold for S, so a list of weapons reads as a ladder
// (Bronze, Iron, Silver...) even without pictures. Used by the share picture (og-card.tsx), and
// meant for Items' picture-less tiles too (the 2026-12-10 review). `ink` is the text color that
// reads on it: white on the darker bronzes, the site's ink on the light golds.

// Each step a clear jump from the next, so an E reads apart from a D in a row of tiles.
const LADDER: Record<string, { bg: string; ink: string }> = {
  E: { bg: '#553420', ink: '#ffffff' },
  D: { bg: '#87542f', ink: '#ffffff' },
  C: { bg: '#a86f3c', ink: '#ffffff' },
  B: { bg: '#c78f42', ink: '#15171c' },
  A: { bg: '#dfac3e', ink: '#15171c' },
  S: { bg: '#f4cd55', ink: '#15171c' },
};

/** Whether this is a letter on the ladder (E to S), not "Unlisted" or a number. */
export const isRank = (rank?: string) => Boolean(rank && LADDER[rank.trim().toUpperCase()]);

export function rankColor(rank: string) {
  return LADDER[rank.trim().toUpperCase()] ?? LADDER.E;
}

/** A rank's place on the ladder, E first (0) up to S (5); anything else after them all. */
export function rankStep(rank?: string) {
  const i = rank ? 'EDCBAS'.indexOf(rank.trim().toUpperCase()) : -1;
  return rank && rank.trim().length === 1 && i >= 0 ? i : 99;
}
