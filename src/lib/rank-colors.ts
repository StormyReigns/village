// A ranked item's color, bronze for E up to gold for S, so a list of weapons reads as a ladder
// (Bronze, Iron, Silver...) even without pictures. Used by the share picture (og-card.tsx), and
// meant for Items' picture-less tiles too (the 2026-12-10 review). `ink` is the text color that
// reads on it: white on the darker bronzes, the site's ink on the light golds.

const LADDER: Record<string, { bg: string; ink: string }> = {
  E: { bg: '#6e4326', ink: '#ffffff' },
  D: { bg: '#8a5631', ink: '#ffffff' },
  C: { bg: '#a1683a', ink: '#ffffff' },
  B: { bg: '#b98234', ink: '#15171c' },
  A: { bg: '#d29e2c', ink: '#15171c' },
  S: { bg: '#ecbd2b', ink: '#15171c' },
};

/** Whether this is a letter on the ladder (E to S), not "Unlisted" or a number. */
export const isRank = (rank?: string) => Boolean(rank && LADDER[rank.trim().toUpperCase()]);

export function rankColor(rank: string) {
  return LADDER[rank.trim().toUpperCase()] ?? LADDER.E;
}
