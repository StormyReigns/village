'use client';

import { useEffect, useRef, type RefObject } from 'react';

// Dragging a tray by its handle (the tier list's tray, the map's place tray, the Workshop's preview
// sheet). Three things make it feel instant on a phone:
//
// 1. It follows the finger through pointer events and touch events both. On an iPhone, Safari
//    cancels the pointer of a touch that lands while the page still glides from a flick, so a tray
//    that only listened to pointers ignored you until the page stopped; the touch events go on.
//    While the page glides, the touch is also claimed (preventDefault on touchstart), which stops
//    the page and keeps it from scrolling under the drag. A mouse or pen uses pointer events.
// 2. While the finger moves, `onMove` is called right in the finger's event (browsers send those once a
//    frame, just before drawing), for the caller to move the tray with a transform or a CSS variable on
//    the element itself. Nothing is redrawn by React.
// 3. On release, `onEnd` gets where the finger ended up and how fast it was going, and the caller
//    keeps the result in state, once.

export interface TrayDragEnd {
  /** Finger travel since the start, in px (down is positive). */
  dy: number;
  /** Speed at release, px per ms (down is positive). */
  speed: number;
  /** False for a tap: the finger never went past the threshold. */
  moved: boolean;
}

export interface TrayDragOptions {
  /** The drag has begun (the finger went past the threshold). Return false to refuse it. */
  onStart?: (handle: HTMLElement) => boolean | void;
  /** Called as the finger moves (once a frame), with its travel in px. Write to the element here. */
  onMove: (dy: number) => void;
  /** The finger lifted (or the drag was cancelled: then `moved` is false and `dy` 0). */
  onEnd: (end: TrayDragEnd) => void;
  /** Touches that start on these are left alone (a button inside the handle keeps its tap). */
  ignore?: string;
  /** Px the finger moves before it counts as a drag rather than a tap. */
  threshold?: number;
  /** Asked when a touch starts: false leaves it to the page (a handle that's hidden on wide screens). */
  active?: (handle: HTMLElement) => boolean;
}

// When anything on the page last scrolled: scrolling within the last moment means it's gliding.
let lastScroll = -Infinity;
let watching = false;
function watchScrolling() {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  window.addEventListener('scroll', () => { lastScroll = performance.now(); }, { capture: true, passive: true });
}
const gliding = () => performance.now() - lastScroll < 150;

/** Stops the page if it's still gliding from a flick. */
export function stopPageGlide() {
  const el = document.scrollingElement;
  if (el) el.scrollTo({ top: el.scrollTop, left: el.scrollLeft, behavior: 'instant' });
}

/** Whether the person asked for less motion (their system setting). */
export function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Wires a tray handle for dragging. Put the returned ref (or `existing`, a ref the component already
 * keeps on it) on the handle, which should also have
 * `touch-action: none`. The options can change on every render; the latest ones are used.
 */
export function useTrayDrag<T extends HTMLElement>(options: TrayDragOptions, existing?: RefObject<T | null>) {
  const own = useRef<T>(null);
  const ref = existing ?? own;
  const opts = useRef(options);
  useEffect(() => { opts.current = options; });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    watchScrolling();
    // One drag at a time. A finger is followed by its pointer events (they come first, and Chrome
    // holds back the first touchmove until the finger has gone a little way) and by its touch events
    // (Safari cancels the pointer when it thinks the page should scroll, but its touches go on).
    type Drag = { mouse: boolean; touch: number | null; y: number; dy: number; moved: boolean; last: { y: number; t: number }; prev: { y: number; t: number } };
    let d: Drag | null = null;

    const begin = (mouse: boolean, y: number) => {
      const now = performance.now();
      d = { mouse, touch: null, y, dy: 0, moved: false, last: { y, t: now }, prev: { y, t: now } };
    };
    const step = (y: number) => {
      if (!d || y === d.last.y) return; // the same move, told twice (pointer and touch)
      const now = performance.now();
      d.prev = d.last; d.last = { y, t: now };
      d.dy = y - d.y;
      if (!d.moved) {
        if (Math.abs(d.dy) <= (opts.current.threshold ?? 4)) return;
        if (opts.current.onStart?.(el) === false) { d = null; return; }
        d.moved = true;
        stopPageGlide();
      }
      opts.current.onMove(d.dy);
    };
    const finish = (cancelled: boolean) => {
      if (!d) return;
      const done = d;
      d = null;
      const dt = Math.max(1, done.last.t - done.prev.t);
      // A finger held still before lifting has no speed left.
      const speed = performance.now() - done.last.t > 80 ? 0 : (done.last.y - done.prev.y) / dt;
      opts.current.onEnd(cancelled ? { dy: 0, speed: 0, moved: false } : { dy: done.dy, speed, moved: done.moved });
    };
    const skip = (t: EventTarget | null) => {
      if (opts.current.active?.(el) === false) return true;
      const ig = opts.current.ignore;
      return Boolean(ig && t instanceof Element && t.closest(ig) && el.contains(t.closest(ig)));
    };

    // Pointers: a mouse or pen, and a finger for as long as the browser lets its pointer run.
    const pointerDown = (e: PointerEvent) => {
      if (d || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || skip(e.target)) return;
      begin(e.pointerType !== 'touch', e.clientY);
      if (e.pointerType !== 'touch') try { el.setPointerCapture(e.pointerId); } catch { /* the drag still works without it */ }
    };
    const pointerMove = (e: PointerEvent) => { if (d && e.isPrimary) step(e.clientY); };
    const pointerUp = (e: PointerEvent) => {
      if (!d || !e.isPrimary) return;
      // A finger's pointer cancelled (Safari, while the page glides): its touch events carry on.
      if (e.type === 'pointercancel' && e.pointerType === 'touch' && d.touch !== null) return;
      finish(e.type === 'pointercancel');
    };

    // Touches.
    const touchStart = (e: TouchEvent) => {
      if (e.touches.length > 1 || skip(e.target)) return;
      const t = e.changedTouches[0];
      // While the page glides, claim the touch: the page stops and won't take it for the scroll.
      // Otherwise touch-action: none already keeps the page still, and claiming every touch would
      // send each finger move down a slower path.
      if (gliding() && e.cancelable) e.preventDefault();
      if (!d) begin(false, t.clientY);
      if (d && !d.mouse) d.touch = t.identifier;
    };
    const touchOf = (e: TouchEvent) => d?.touch == null ? undefined : [...e.changedTouches].find((t) => t.identifier === d!.touch);
    const touchMove = (e: TouchEvent) => {
      const t = touchOf(e);
      if (t) step(t.clientY);
    };
    const touchEnd = (e: TouchEvent) => { if (touchOf(e)) finish(e.type === 'touchcancel'); };

    el.addEventListener('touchstart', touchStart, { passive: false });
    el.addEventListener('touchmove', touchMove, { passive: true });
    el.addEventListener('touchend', touchEnd);
    el.addEventListener('touchcancel', touchEnd);
    el.addEventListener('pointerdown', pointerDown);
    el.addEventListener('pointermove', pointerMove);
    el.addEventListener('pointerup', pointerUp);
    el.addEventListener('pointercancel', pointerUp);
    return () => {
      el.removeEventListener('touchstart', touchStart);
      el.removeEventListener('touchmove', touchMove);
      el.removeEventListener('touchend', touchEnd);
      el.removeEventListener('touchcancel', touchEnd);
      el.removeEventListener('pointerdown', pointerDown);
      el.removeEventListener('pointermove', pointerMove);
      el.removeEventListener('pointerup', pointerUp);
      el.removeEventListener('pointercancel', pointerUp);
    };
  }, [ref]);

  return ref;
}
