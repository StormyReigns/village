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

/** When the page stops picking words (ms into the touch): it restyles everything on it, 25 ms for a list of 394 on a slow phone, so
 *  never in the frame that shows the press. Well before an iPhone starts picking, at half a second. */
const HUSH_MS = 250;

/** Things in a message with a hold, or a text box, of their own: a reaction says who reacted. */
const OWN = 'input, textarea, select, form, [data-reactions] button';

/** On something with a tap of its own that is held like the rest of its card: an entry's picture (app/MyPlay.tsx). */
export const HOLD_TOO = 'data-hold-too';
/** Whether what was touched has a hold of its own, so this isn't one. */
export const holdsItself = (target: Element, own: string) => { const hit = target.closest(own); return Boolean(hit && !hit.hasAttribute(HOLD_TOO)); };

/** Calls `onHold` when a finger rests on `row`, but not on what has a hold of its `own` (entries and Blocks: app/Talk.tsx). `touched()` says whether a finger was just on it, for the menu event a
 *  phone sends on its own long-press. `within`: one listener for a whole page of things to hold (every entry of a Page: app/MyPlay.tsx):
 *  which of them was touched, or null for none. `pressMs`: how long until it shows it's being held. */
export function useHold(row: RefObject<HTMLElement | null>, onHold: (held: HTMLElement) => void, own = OWN, { within, pressMs = HOME_MOTION.ringDelayMs }: { within?: (target: Element) => HTMLElement | null; pressMs?: number } = {}) {
  const act = useRef(onHold), pick = useRef(within);
  useEffect(() => { act.current = onHold; pick.current = within; });
  const last = useRef(-Infinity);
  useEffect(() => {
    const box = row.current;
    if (!box) return;
    /** What's under the finger. */
    let el = box;
    watchScrolling();
    let g: HomeGesture | null = null, finger: number | null = null, timer = 0, press = 0, hush = 0, ease = 0, held = false;
    const root = document.documentElement;
    /** The message settles back: a finger that lifted or moved off isn't a hold. */
    const letGo = () => {
      clearTimeout(timer); clearTimeout(press); cancelAnimationFrame(press); clearTimeout(hush);
      if (el.dataset.pressing === undefined) return;
      delete el.dataset.pressing;
      el.dataset.released = '';
      clearTimeout(ease);
      const was = el;
      ease = window.setTimeout(() => { delete was.dataset.released; }, HOLD_MOTION.closeMs);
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
      if (holdsItself(e.target as Element, own)) return;
      const at = pick.current ? pick.current(e.target as Element) : box;
      if (!at) return;
      if (at !== el) { clearTimeout(ease); delete el.dataset.released; el = at; }
      const t = e.changedTouches[0], t0 = performance.now();
      last.current = t0;
      g = new HomeGesture(t.clientX, t.clientY, t0, gliding(el));
      finger = t.identifier;
      window.addEventListener('scroll', scrolled, { capture: true, passive: true });
      if (g.stopper) return;
      const pressed = () => { delete el.dataset.released; el.dataset.pressing = ''; };
      // Chrome holds every timer back for about 100 ms once a finger lands, but not its frames: a quick press counts those.
      if (pressMs < HOME_MOTION.ringDelayMs) {
        const frame = () => { if (performance.now() - t0 >= pressMs) pressed(); else press = requestAnimationFrame(frame); };
        press = requestAnimationFrame(frame);
      } else press = window.setTimeout(pressed, pressMs);
      hush = window.setTimeout(() => {
        // An iPhone picks words from whatever is under the finger half a second in, which by then is the menu that opened
        // there: nothing on the page can be picked while a finger rests on a message (globals.css).
        root.dataset.holding = '';
      }, pressMs < HOME_MOTION.ringDelayMs ? HUSH_MS : pressMs);
      timer = window.setTimeout(() => {
        if (!g?.holdDue(t0 + GESTURE.holdMs)) return;
        held = true;
        delete el.dataset.pressing;
        haptic();
        // The tip its landing opened (a time's) closes.
        window.dispatchEvent(new Event(SWIPED));
        act.current(el);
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
    box.addEventListener('touchstart', start, { passive: true });
    box.addEventListener('touchmove', move, { passive: true });
    box.addEventListener('touchend', end, { passive: false });
    box.addEventListener('touchcancel', cancel);
    return () => {
      rest();
      box.removeEventListener('touchstart', start);
      box.removeEventListener('touchmove', move);
      box.removeEventListener('touchend', end);
      box.removeEventListener('touchcancel', cancel);
    };
  }, [row, own, pressMs]);
  return { touched: () => performance.now() - last.current < 1000 };
}
