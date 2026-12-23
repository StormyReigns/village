// The chat header's swipe (Build 28, docs/forums.md): right goes back to the previous chat, left goes forward. Like the
// Home button's home-gesture.ts, this only decides what a touch was; the header (src/components/forum/ChatHeader.tsx)
// feeds it the finger's moves. Every threshold is here, in one place; the ones that mean the same as the Home button's
// are the Home button's.
import { GESTURE } from './home-gesture.ts';

export const SWIPE = {
  /** A touch that lands this close (px) to either side of the screen is the phone's own (an iPhone's swipe back). */
  edgePx: 30,
  /** Past this (px) it's a drag, never a tap, and its direction is settled for good. */
  slopPx: GESTURE.slopPx,
  /** Mostly sideways: the upright travel at most this share of the sideways travel. */
  maxUpright: GESTURE.swipeMaxSideways,
  /** A swipe goes at least this far (px), at any speed... */
  minPx: 56,
  /** ...or this far, if it's quick... */
  flickPx: 28,
  /** ...at least this fast (px per ms) from landing to lifting. */
  flickSpeed: 0.5,
} as const;

export type SwipeResult = 'back' | 'forward' | 'none';

/** One finger on the header, from landing to lifting (px, ms). `width` is the screen's. */
export class HeaderSwipe {
  private x0: number;
  private y0: number;
  private t0: number;
  /** Whose touch it is: still deciding, the header's, or not ours (a scroll, the phone's edge). */
  owner: 'open' | 'header' | 'other';
  /** How far it has gone sideways: right is positive. */
  dx = 0;
  private dy = 0;

  constructor(x: number, y: number, t: number, width: number) {
    this.x0 = x;
    this.y0 = y;
    this.t0 = t;
    this.owner = x < SWIPE.edgePx || x > width - SWIPE.edgePx ? 'other' : 'open';
  }

  private get sideways() { return Math.abs(this.dy) <= Math.abs(this.dx) * SWIPE.maxUpright; }

  move(x: number, y: number) {
    this.dx = x - this.x0;
    this.dy = y - this.y0;
    if (this.owner === 'open' && Math.hypot(this.dx, this.dy) >= SWIPE.slopPx) this.owner = this.sideways ? 'header' : 'other';
  }

  end(x: number, y: number, t: number): SwipeResult {
    this.move(x, y);
    if (this.owner !== 'header' || !this.sideways) return 'none';
    const far = Math.abs(this.dx), quick = far / Math.max(1, t - this.t0) >= SWIPE.flickSpeed;
    if (far < SWIPE.minPx && !(quick && far >= SWIPE.flickPx)) return 'none';
    return this.dx > 0 ? 'back' : 'forward';
  }
}
