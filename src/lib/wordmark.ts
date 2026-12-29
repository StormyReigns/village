import type { CSSProperties } from 'react';

/**
 * The slice through the word "village": one band across the middle of its letters slides right. Three windows lie under each
 * other, each showing its own part of the same word. One place for it, so every "village" is cut alike: `Wordmark` (Logo.tsx)
 * and the footer of a copied picture (capture.ts), which is built outside React. It's a still look: nothing moves.
 * The windows are boxes that hide what's outside them, not a `clip-path`: a browser puts a box's edges on whole pixels, where a
 * `clip-path` left a gray line along the cut on any screen where it fell between two (2026-12-29).
 */
export const WORD_CLASS = 'relative inline-block font-extrabold leading-none tracking-[-0.03em]';

/** From and to, down the word's line, and how far that part slides, in em. Room above and below for the "l" and the "g". */
const BANDS = [[-0.3, 0.52, 0], [0.52, 0.64, 0.09], [0.64, 1.3, 0]];
/** Room beside the word, so the band that slides isn't cut off. */
const SIDE = 0.3;
const em = (n: number) => `${+n.toFixed(2)}em`;

export const WORD_PARTS: { box: CSSProperties; word: CSSProperties }[] = BANDS.map(([from, to, slide]) => ({
  box: { position: 'absolute', overflow: 'hidden', left: em(-SIDE), right: em(-SIDE), top: em(from), height: em(to - from) },
  word: { position: 'absolute', left: em(SIDE + slide), top: em(-from) },
}));
