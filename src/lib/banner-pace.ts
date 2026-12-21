import type { CSSProperties } from 'react';

// The front page banner's pace (Build 21, docs/home.md): every timing of the ghost becoming an entry, in one place.
// Tune here. The steps run in this order; BannerStage waits each one out, and the CSS transitions read their lengths
// from the variables below (set on the banner, so they reach the card and, on a phone, the strip's hatching).

/** How long each step lasts, in ms. */
export const PACE = {
  /** Waits on the builders' side as a ghost. */
  ghost: 3000,
  /** Slides across the line. Computers only: on a phone the card changes in place and this step is skipped. */
  cross: 1900,
  /** The part it changed fills in (bars fill, a picture snaps in, a pin drops). */
  fill: 2600,
  /** Its edge turns solid and "Added by" shows. */
  solid: 1400,
  /** Rests, finished, before the next one. On a phone the hatching behind it fades away first (SETTLE). */
  done: 4500,
  /** Fades out; the next ghost fades in as long. */
  leave: 900,
} as const;

/** On a phone, how long the hatching behind the finished card takes to fade away (at the start of `done`). */
export const SETTLE = 1400;

export type PaceStep = keyof typeof PACE;
export const STEP_ORDER: PaceStep[] = ['ghost', 'cross', 'fill', 'solid', 'done', 'leave'];

/** The transitions' lengths, as CSS variables (globals.css, "Home banner"). */
export function paceVars(): CSSProperties {
  return {
    '--pace-cross': `${PACE.cross}ms`,
    '--pace-fill': `${Math.round(PACE.fill * 0.85)}ms`,
    '--pace-solid': `${Math.round(PACE.solid * 0.8)}ms`,
    '--pace-settle': `${SETTLE}ms`,
    '--pace-leave': `${PACE.leave}ms`,
  } as CSSProperties;
}
