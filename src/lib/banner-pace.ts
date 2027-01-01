import type { CSSProperties } from 'react';

// The build animation's pace (Build 21, docs/home.md): every timing of the ghost becoming an entry, in one place.
// Tune here. The steps run in this order; BannerStage waits each one out, and the CSS transitions read their lengths
// from the variables below (set around it, so they reach the card and the strip's hatching).

/** How long each step lasts, in ms. */
export const PACE = {
  /** Waits as a ghost. */
  ghost: 3000,
  /** The part it changed fills in (bars fill, a picture snaps in, a pin drops). */
  fill: 2600,
  /** Its edge turns solid and "Added by" shows. */
  solid: 1400,
  /** Rests, finished, before the next one. The hatching behind it fades away first (SETTLE). */
  done: 4500,
  /** Fades out; the next ghost fades in as long. */
  leave: 900,
} as const;

/** How long the hatching behind the finished card takes to fade away (at the start of `done`). */
export const SETTLE = 1400;

export type PaceStep = keyof typeof PACE;
export const STEP_ORDER: PaceStep[] = ['ghost', 'fill', 'solid', 'done', 'leave'];

/** The transitions' lengths, as CSS variables (globals.css, "The build animation"). */
export function paceVars(): CSSProperties {
  return {
    '--pace-fill': `${Math.round(PACE.fill * 0.85)}ms`,
    '--pace-solid': `${Math.round(PACE.solid * 0.8)}ms`,
    '--pace-settle': `${SETTLE}ms`,
    '--pace-leave': `${PACE.leave}ms`,
  } as CSSProperties;
}
