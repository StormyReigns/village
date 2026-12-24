'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { GESTURE, HomeGesture } from '@/lib/home-gesture';
import { haptic } from '@/lib/haptic';
import { HOLD_MOTION, HOME_MOTION } from '@/lib/home-motion';
import { SWIPED } from '@/lib/tip';

// Press and hold on a chat message (Build 30, docs/chat.md): the Home button's gesture reader and thresholds
// (src/lib/home-gesture.ts), so both holds feel the same. Unlike the button, a message never claims the touch as it
// lands: the list still scrolls and its links still tap. Only a touch that became a hold, or that landed while the list
// was gliding from a flick, loses the tap that would follow.

/** When each scroller last moved: one that did within a moment is still gliding. */
const moved = new WeakMap<Node, number>();
let watching = false;
function watchScrolling() {
  if (watching) return;
  watching = true;
  window.addEventListener('scroll', (e) => { moved.set(e.target as Node, performance.now()); }, { capture: true, passive: true });
}
function gliding(el: HTMLElement) {
  for (let n: Node | null = el; n; n = n.parentNode) if (performance.now() - (moved.get(n) ?? -Infinity) < GESTURE.glideMs) return true;
  return false;
}

/** Things in a message with a hold, or a text box, of their own: a reaction says who reacted, a live window is its own chat. */
const OWN = 'input, textarea, select, form, [data-reactions] button, [data-chat-window]';

/** Calls `onHold` when a finger rests on `row`, but not on what has a hold of its `own` (entries and Blocks: app/Talk.tsx). `touched()` says whether a finger was just on it, for the menu event a
 *  phone sends on its own long-press. */
export function useHold(row: RefObject<HTMLElement | null>, onHold: () => void, own = OWN) {
  const act = useRef(onHold);
  useEffect(() => { act.current = onHold; });
  const last = useRef(-Infinity);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    watchScrolling();
    let g: HomeGesture | null = null, finger: number | null = null, timer = 0, press = 0, ease = 0, held = false;
    const root = document.documentElement;
    /** The message settles back: a finger that lifted or moved off isn't a hold. */
    const letGo = () => {
      clearTimeout(timer); clearTimeout(press);
      if (el.dataset.pressing === undefined) return;
      delete el.dataset.pressing;
      el.dataset.released = '';
      clearTimeout(ease);
      ease = window.setTimeout(() => { delete el.dataset.released; }, HOLD_MOTION.closeMs);
    };
    const rest = () => {
      letGo();
      g = null; finger = null;
      delete root.dataset.holding;
      window.removeEventListener('scroll', scrolled, { capture: true });
    };
    // A list moving under the finger is a scroll, not a hold.
    const scrolled = (e: Event) => { if (g && (e.target as Node).contains(el)) { g.scrolled(); letGo(); } };
    const find = (e: TouchEvent) => [...e.changedTouches].find((t) => t.identifier === finger);
    const start = (e: TouchEvent) => {
      // A second finger is a pinch.
      if (g) { g.cancel(); rest(); return; }
      held = false;
      if ((e.target as Element).closest(own)) return;
      const t = e.changedTouches[0], t0 = performance.now();
      last.current = t0;
      g = new HomeGesture(t.clientX, t.clientY, t0, gliding(el));
      finger = t.identifier;
      window.addEventListener('scroll', scrolled, { capture: true, passive: true });
      if (g.stopper) return;
      press = window.setTimeout(() => {
        delete el.dataset.released;
        el.dataset.pressing = '';
        // An iPhone picks words from whatever is under the finger half a second in, which by then is the menu that opened
        // there: nothing on the page can be picked while a finger rests on a message (globals.css).
        root.dataset.holding = '';
      }, HOME_MOTION.ringDelayMs);
      timer = window.setTimeout(() => {
        if (!g?.holdDue(t0 + GESTURE.holdMs)) return;
        held = true;
        delete el.dataset.pressing;
        haptic();
        // The tip its landing opened (a time's) closes.
        window.dispatchEvent(new Event(SWIPED));
        act.current();
      }, GESTURE.holdMs);
    };
    const move = (e: TouchEvent) => {
      const t = find(e);
      if (!g || !t || held) return;
      g.move(t.clientX, t.clientY);
      if (g.dragging) letGo();
    };
    const end = (e: TouchEvent) => {
      if (!g || !find(e)) return;
      last.current = performance.now();
      // A hold, or a touch that only stopped the list, isn't also a tap on what's under it.
      if ((held || (g.stopper && !g.dragging)) && e.cancelable) e.preventDefault();
      rest();
    };
    const cancel = (e: TouchEvent) => { if (g && find(e)) { last.current = performance.now(); g.cancel(); rest(); } };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end, { passive: false });
    el.addEventListener('touchcancel', cancel);
    return () => {
      rest();
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', cancel);
    };
  }, [row, own]);
  return { touched: () => performance.now() - last.current < 1000 };
}
