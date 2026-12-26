// How the smart Home button moves (docs/home-button.md, "Motion"). Every timing and distance is here, in one place: STICK
// is the button itself with its search sheet and hold menu (the Stick, 2026-12-26: springs, src/lib/springs.ts), and
// HOME_MOTION the calm timings the rest of the site takes from it (chats, the forum's way back, hints). Calm, not flashy
// (Matt, 2026-12-21: the header animation felt too exciting). Which gesture a touch was, and its thresholds, stay in
// home-gesture.ts.
//
// Under reduced motion nothing moves: the button doesn't follow the finger, there's no idle hint, and the sheet and
// menu appear in place.

import { GESTURE } from './home-gesture.ts';
import { MOVE } from './motion.ts';

export const STICK = {
  /** How hard each part is pulled to its place, and how much that's slowed down. */
  springs: {
    /** The stick, sideways and upright. */
    x: [420, 29], y: [420, 29],
    /** Sinking under a finger. */
    press: [900, 46],
    /** The yellow behind it as a hold goes through. */
    hold: [500, 45],
    /** The search sheet, the hold menu, and the words over the bar. */
    sheet: [230, 28], menu: [520, 40], chip: [700, 52],
    /** The arrow's hop. */
    hop: [260, 18],
  },
  /** While holding, the yellow comes up slowly instead: from this long after the finger lands (ms), so a tap never flashes
   *  it, to this share by the time the hold goes through. */
  fill: [60, 15], fillFromMs: 120, fillTo: 0.8,
  /** It goes with the finger this much of the way at first, and never further than this (px), sideways and upright. */
  follow: 0.62, maxX: 11, maxY: 12,
  /** What's drawn on it goes this much further, and its shine this much the other way, so it reads as tipping. */
  inner: 0.28, shine: 0.35,
  /** How much smaller it gets when pressed. */
  press: 0.05,
  /** Pulled up past this (px), the search sheet comes with the finger, a bit faster than it, up to this share of the way. */
  peekFromPx: 12, peekRatio: 1.25, peekMax: 0.6,
  /** Past this (px), the words over the bar say what letting go would do. */
  sayFromPx: 14,
  /** Held, the finger goes this far (px) before it starts picking from the menu. */
  pickFromPx: 14,
  /** How dark the page gets behind the sheet, and behind the menu. */
  dimSheet: 0.45, dimMenu: 0.22,
  /** Pulled down this share of its height, or flicked down this fast (px per ms), the sheet closes. */
  closeAt: 0.25, closeSpeed: 0.5,
  /** The idle hint's hops: how long the arrow stays up, and when the second one starts (ms). */
  hopMs: 190, hopAgainMs: 620,
} as const;

export const HOME_MOTION = {
  /** One soft ease for everything: quick to start, long gentle settle, no overshoot. */
  ease: MOVE.ease,
  /** Settling back when a finger lifts (ms). */
  releaseMs: 280,
  /** A sheet rising on a computer (ms), and how far it rises from (px). */
  sheetMs: MOVE.openMs,
  sheetFromPx: 14,
  /** A small menu opening (ms). */
  menuMs: MOVE.smallMs,

  /** While dragging, a thing follows the finger this share of the way... */
  followRatio: 0.4,
  /** ...easing off toward at most this far (px), like a rubber band. */
  followMaxPx: 14,
  /** A swipe's hint starts to show once the drag is this share of the way to a swipe. */
  hintFrom: 0.5,

  /** A held message starts to give after this long (ms), so a tap never shows it. */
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

/** The timings as CSS variables, written once into the page (AppNav), for its menu and its sheet on a computer. */
export const homeMotionCss = `:root{--hm-ease:${HOME_MOTION.ease};--hm-release:${HOME_MOTION.releaseMs}ms;`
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
