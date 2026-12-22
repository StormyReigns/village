// The smart Home button (Build 22, working name V-Stick, docs/home-button.md): one button in the game app's bottom
// bar that reads four gestures from a finger. This file only decides which gesture a touch was; the button
// (src/components/app/HomeStick.tsx) feeds it the finger's moves and acts on the answer. Accidental taps are the
// biggest worry (Matt, 2026-12-20), so a tap is strict and everything else needs a clear, deliberate move.
//
// Every threshold is here, in one place.
export const GESTURE = {
  /** A tap lifts within this long (ms)... */
  tapMaxMs: 250,
  /** ...and the finger never strays this far (px) from where it landed. Past this it's a drag, never a tap. */
  slopPx: 8,
  /** A swipe goes at least this far (px) up or down... */
  swipeMinPx: 40,
  /** ...mostly upright: the sideways travel at most this share of the upright travel (0.5 ≈ within 27° of vertical). */
  swipeMaxSideways: 0.5,
  /** A hold: the finger stays put (within slopPx) this long (ms). */
  holdMs: 450,
  /** The page counts as still gliding from a flick if it scrolled this recently (ms). */
  glideMs: 150,
} as const;

export type GestureResult = 'tap' | 'swipe-up' | 'swipe-down' | 'hold' | 'none';

/**
 * One finger on the button, from landing to lifting. Times are in ms and positions in px (screen y grows downward),
 * as the caller measures them. Feed it `move`, `scrolled` and `holdDue` as they happen; `end` says what it was.
 */
export class HomeGesture {
  private x0: number;
  private y0: number;
  private t0: number;
  private far = 0;
  private dx = 0;
  private dy = 0;
  /** It landed while the page was gliding: this touch only stops the page. */
  readonly stopper: boolean;
  /** The page scrolled under the finger: no tap and no hold. */
  private scrolledUnder = false;
  private held = false;
  private cancelled = false;

  constructor(x: number, y: number, t: number, pageGliding: boolean) {
    this.x0 = x;
    this.y0 = y;
    this.t0 = t;
    this.stopper = pageGliding;
  }

  /** The finger moved. */
  move(x: number, y: number) {
    this.dx = x - this.x0;
    this.dy = y - this.y0;
    this.far = Math.max(this.far, Math.hypot(this.dx, this.dy));
  }

  /** The finger has gone past the slop: it's a drag now, and can't be a tap or a hold. */
  get dragging() { return this.far >= GESTURE.slopPx; }

  /** The page scrolled while the finger was down. */
  scrolled() { this.scrolledUnder = true; }

  /** The touch was taken away (the browser cancelled it): nothing happens. */
  cancel() { this.cancelled = true; }

  /** Asked once the hold time has passed: true if this touch is now a hold (and it then can't be anything else). */
  holdDue(t: number): boolean {
    if (this.held || this.cancelled || this.stopper || this.scrolledUnder || this.dragging) return false;
    if (t - this.t0 < GESTURE.holdMs) return false;
    this.held = true;
    return true;
  }

  /** The finger lifted here, at this time: what the touch was. */
  end(x: number, y: number, t: number): GestureResult {
    this.move(x, y);
    if (this.cancelled || this.stopper || this.held) return 'none';
    if (!this.dragging) {
      return !this.scrolledUnder && t - this.t0 < GESTURE.tapMaxMs ? 'tap' : 'none';
    }
    const up = Math.abs(this.dy);
    if (up >= GESTURE.swipeMinPx && Math.abs(this.dx) <= up * GESTURE.swipeMaxSideways) {
      return this.dy < 0 ? 'swipe-up' : 'swipe-down';
    }
    return 'none';
  }
}
