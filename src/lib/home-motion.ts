// How the smart Home button moves (Build 23, docs/home-button.md). Every timing and distance for its motion is here,
// in one place: the press, the button following a finger, the swipe hints, the hold ring, the sheet and menu opening,
// and the quiet idle hint. Calm, not flashy (Matt, 2026-12-21: the header animation felt too exciting): short, soft
// easing, small distances. Which gesture a touch was, and its thresholds, stay in home-gesture.ts.
//
// Under reduced motion nothing moves: the button doesn't follow the finger, there's no idle hint, and the sheet and
// menu appear in place.

import { GESTURE } from './home-gesture.ts';
import { MOVE } from './motion.ts';

export const HOME_MOTION = {
  /** One soft ease for everything: quick to start, long gentle settle, no overshoot. */
  ease: MOVE.ease,
  /** The button sinking under a finger (ms). */
  pressMs: 110,
  /** Settling back when the finger lifts (ms). */
  releaseMs: 280,
  /** The builder tools sheet rising (ms) and how far it rises from (px). */
  sheetMs: MOVE.openMs,
  sheetFromPx: 14,
  /** The hold menu (Back, Discussion, Share) opening (ms). */
  menuMs: MOVE.smallMs,

  /** While dragging, the button follows the finger this share of the way... */
  followRatio: 0.4,
  /** ...easing off toward at most this far (px), like a rubber band. */
  followMaxPx: 14,
  /** It leans toward the swipe: the house and label inside move this much further than the key (a share of its
   *  travel), so it reads as tipping without any 3D (CLAUDE.md, Layers: no 3D on touch). */
  lean: 0.45,
  /** The swipe hint (an arrow beside the button) starts to show once the drag is this share of the way to a swipe. */
  hintFrom: 0.5,

  /** The ring that fills while holding starts after this long (ms), so a tap never flashes it. */
  ringDelayMs: 110,

  /** The idle hint: after this long without touching or scrolling (ms)... */
  idleAfterMs: 6000,
  /** ...the button shows one thing it does, taking this long (ms)... */
  idleHintMs: MOVE.hintMs,
  /** ...at most once a page visit, and never again sooner than this (ms). */
  idleGapMs: 60_000,
} as const;

/** A chat message held with a finger (src/components/chat/MessageMenu.tsx): one motion from the press to the menu and back. */
export const HOLD_MOTION = {
  /** The message sinks to this size as it's held, and lifts to this once it is. */
  press: 0.98, lift: 1.015,
  /** The page dimming, the message rising and its menu unfolding (ms); the menu starts this much later. */
  openMs: MOVE.openMs, menuLagMs: 40,
  /** All of it going back (ms). */
  closeMs: MOVE.backMs,
} as const;

/** The rubber band: follows `ratio` of the finger at first, never past `max`. */
export function follow(d: number, ratio: number = HOME_MOTION.followRatio, max: number = HOME_MOTION.followMaxPx): number {
  return max * Math.tanh((d * ratio) / max);
}

/** How strongly to show a swipe hint (0 to 1) for an upright drag of `dist` px when a swipe needs `swipe` px. */
export function hintStrength(dist: number, swipe: number, from: number = HOME_MOTION.hintFrom): number {
  const p = Math.abs(dist) / swipe;
  if (p < from) return 0;
  return Math.min(1, (p - from) / (1 - from));
}

/** The timings as CSS variables, written once into the page (AppNav), for the button, its sheet and its menu. */
export const homeMotionCss = `:root{--hm-ease:${HOME_MOTION.ease};--hm-press:${HOME_MOTION.pressMs}ms;--hm-release:${HOME_MOTION.releaseMs}ms;`
  + `--hm-sheet:${HOME_MOTION.sheetMs}ms;--hm-sheet-from:${HOME_MOTION.sheetFromPx}px;--hm-menu:${HOME_MOTION.menuMs}ms;--hm-hint:${HOME_MOTION.idleHintMs}ms;`
  + `--hm-hold-fill:${GESTURE.holdMs - HOME_MOTION.ringDelayMs}ms}`;

/** The gestures the idle hint can show, in the order it shows them. One the player has used is never hinted again. */
export const HINTS = ['up', 'hold', 'down'] as const;
export type Hint = (typeof HINTS)[number];

/** The next hint to show, or null once every gesture has been used. `shown` counts hints shown so far (to rotate). */
export function nextHint(used: readonly string[], shown: number): Hint | null {
  const left = HINTS.filter((h) => !used.includes(h));
  return left.length ? left[shown % left.length] : null;
}
