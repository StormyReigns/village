// A sheet pulled down with a finger to close it (Build 65: an entry's card opened over a chat). Only what a touch was is
// decided here, every number in one place; src/components/usePullDown.ts feeds it the finger's moves and draws them.
import { GESTURE } from './home-gesture.ts';

export const PULL = {
  /** Past this (px) it's a drag, and whose it is has been settled: the sheet's, or the words' own scrolling. */
  slopPx: GESTURE.slopPx,
  /** Mostly downward: the sideways travel at most this share of the way down. */
  maxSideways: 0.6,
  /** Let go this far down (px) and it closes, at any speed... */
  minPx: 96,
  /** ...or this far, if it's quick... */
  flickPx: 36,
  /** ...at least this fast (px per ms) from landing to lifting. */
  flickSpeed: 0.5,
} as const;

/** Whether a move of `dx`, `dy` from where the finger landed is a pull on the sheet. Null while it's too short to say. */
export function pulls(dx: number, dy: number): boolean | null {
  if (Math.hypot(dx, dy) < PULL.slopPx) return null;
  return dy > 0 && Math.abs(dx) <= dy * PULL.maxSideways;
}

/** Whether letting go `dy` px down after `ms` closes the sheet. */
export const closes = (dy: number, ms: number) => dy >= PULL.minPx || (dy >= PULL.flickPx && dy / Math.max(1, ms) >= PULL.flickSpeed);
