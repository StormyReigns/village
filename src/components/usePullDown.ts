'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { mover } from '@/components/app/mover';
import { MOVE } from '@/lib/motion';
import { closes, pulls } from '@/lib/pull-down';

/** What scrolls under the finger, up to the sheet: a pull only starts while all of it is at its top. */
function atTop(from: Element, sheet: Element) {
  for (let el: Element | null = from; el && el !== sheet.parentElement; el = el.parentElement) {
    if (el.scrollTop > 0) return false;
  }
  return true;
}

/**
 * A swipe down on a sheet closes it (src/lib/pull-down.ts has the numbers): it follows the finger, and lets go either
 * shut or back in its place. Touch only. A pull begins where the sheet's own words are at their top, never in a text box,
 * and never sideways, which is something else's (an update's swipe). It's drawn the way the Home button is (mover.ts).
 */
export function usePullDown(sheet: RefObject<HTMLElement | null>, onClose: () => void, on = true) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const el = sheet.current;
    if (!el || !on) return;
    const move = mover(el);
    let from: { x: number; y: number; t: number } | null = null, ours: boolean | null = null, dy = 0, back: Animation | null = null;
    const start = (e: TouchEvent) => {
      const on = e.target as Element;
      from = null; ours = null; dy = 0;
      if (e.touches.length !== 1 || on.closest('input, textarea, select, [contenteditable="true"]') || !atTop(on, el)) return;
      from = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now() };
    };
    const drag = (e: TouchEvent) => {
      if (!from || ours === false) return;
      const x = e.touches[0].clientX - from.x, y = e.touches[0].clientY - from.y;
      if (ours === null) ours = pulls(x, y);
      if (!ours) return;
      // The words under the finger stay where they are; the sheet moves.
      if (e.cancelable) e.preventDefault();
      dy = Math.max(0, y);
      back?.cancel();
      move({ transform: `translateY(${dy.toFixed(1)}px)`, opacity: '1' });
    };
    const end = () => {
      if (!from || !ours) { from = null; return; }
      const shut = closes(dy, performance.now() - from.t);
      from = null;
      // Shut: it stays where the finger left it until it's gone.
      if (shut) { close.current(); return; }
      move(null);
      back = el.animate([{ transform: `translateY(${dy.toFixed(1)}px)` }, { transform: 'none' }], { duration: MOVE.backMs, easing: MOVE.ease });
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', drag, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', drag);
      el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end);
      move(null); back?.cancel();
    };
  }, [sheet, on]);
}
