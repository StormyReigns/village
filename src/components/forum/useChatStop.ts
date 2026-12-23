'use client';

import { useEffect, useLayoutEffect, useReducer, useSyncExternalStore } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { arrive, getServerTrail, getTrail, leave, nameStop, onLeaving, saveSpot, stepKey, subscribeTrail, type Spot } from '@/lib/chat-trail';
import { pageScrollY, scrollPageTo } from '@/lib/scroll-lock';

/** The chat open now and the ones before and after it (src/lib/chat-trail.ts). */
export function useTrail() {
  // A chat says it's open as it's drawn (useChatStop), which is before React's own listening starts: heard here too, so
  // the header has its way back in the very first frame and never moves under a press.
  const [, again] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => subscribeTrail(again), []);
  return useSyncExternalStore(subscribeTrail, getTrail, getServerTrail);
}

/** How long a spot is held while the chat fills in around it (older messages, pictures, live windows)... */
const SETTLE_MS = 2500;
/** ...and how long to wait for its message to load at all. */
const GIVE_UP_MS = 15_000;

/** The chat's own message list, or null for a forum's list, which scrolls with the page. Undefined: not on screen. */
function scroller(id: string): HTMLElement | null | undefined {
  if (id.startsWith('list|')) return null;
  return [...document.querySelectorAll<HTMLElement>('[data-chat-list]')].find((el) => el.dataset.chatList === id && el.offsetParent !== null);
}
const spotsIn = (list: HTMLElement | null) => (list ? list.querySelectorAll<HTMLElement>(':scope > [id^="msg-"]') : document.querySelectorAll<HTMLElement>('[data-chat-row]'));
const nameOf = (el: HTMLElement) => el.dataset.chatRow ?? el.id;

function measure(id: string): Spot | null {
  const list = scroller(id);
  if (list === undefined) return null;
  const y = list ? list.scrollTop : pageScrollY(), top = list ? list.getBoundingClientRect().top : 0;
  if (!list && y <= 0) return { y: 0 };
  for (const el of spotsIn(list)) {
    const r = el.getBoundingClientRect();
    if (r.height && r.bottom > top + 1) return { y, at: nameOf(el), off: r.top - top };
  }
  return { y };
}

/** Puts the chat at the spot. False while its message isn't there yet. */
function put(id: string, spot: Spot, last: boolean): boolean {
  const list = scroller(id);
  if (list === undefined) return false;
  const el = spot.at ? [...spotsIn(list)].find((x) => nameOf(x) === spot.at) : undefined;
  if (spot.at && !el && !last) return false;
  const now = list ? list.scrollTop : pageScrollY();
  const y = el ? now + el.getBoundingClientRect().top - (list ? list.getBoundingClientRect().top : 0) - spot.off! : spot.y;
  if (Math.abs(y - now) > 0.5) { if (list) list.scrollTop = y; else scrollPageTo(y); }
  return true;
}

/** Holds the spot until the chat has settled around it, or the player takes over. `ready` runs once it's there, or they
 *  have. Returns a way to stop. */
function hold(id: string, spot: Spot, ready: () => void): () => void {
  const start = performance.now();
  let there = 0, frame = 0;
  const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
  const stop = () => { ready(); cancelAnimationFrame(frame); events.forEach((ev) => window.removeEventListener(ev, stop, true)); };
  const step = () => {
    const now = performance.now(), last = now - start > GIVE_UP_MS;
    if (put(id, spot, last)) { there ||= now; ready(); }
    if (last || (there && now - there > SETTLE_MS)) stop(); else frame = requestAnimationFrame(step);
  };
  events.forEach((ev) => window.addEventListener(ev, stop, { capture: true, passive: true }));
  step();
  return stop;
}

/**
 * Makes the chat (or forum list) open now a stop on the way back: Back, the header's swipe and a refresh return to the
 * exact message it was left at. `id`: which chat it is (chatId, listId), or null while that isn't known; `label`: its
 * short name, or null while it loads.
 */
export function useChatStop(id: string | null, label: string | null) {
  // The address says a new step was taken, even within one chat (a link to an older message in it).
  const at = usePathname() + '?' + useSearchParams();
  useLayoutEffect(() => {
    if (id === null) return;
    const { key, spot } = arrive(id, null);
    // Nothing is saved until it's back where it was: a chat still loading opens at its newest message.
    let ready = !spot, timer: ReturnType<typeof setTimeout> | undefined;
    const release = spot ? hold(id, spot, () => { ready = true; }) : () => {};
    // Only while this step is still the open one: after Back, the browser scrolls the page for the next chat before
    // this one is gone.
    const save = () => { const s = ready && stepKey() === key ? measure(id) : null; if (s) saveSpot(key, s); };
    const soon = () => { if (stepKey() !== key) return; clearTimeout(timer); timer = setTimeout(save, 80); };
    const stopFlush = onLeaving(save);
    document.addEventListener('scroll', soon, { capture: true, passive: true });
    // Leaving by a tap: saved in the tap, before anything moves.
    document.addEventListener('click', save, true);
    window.addEventListener('pagehide', save);
    return () => {
      release();
      clearTimeout(timer);
      stopFlush();
      document.removeEventListener('scroll', soon, true);
      document.removeEventListener('click', save, true);
      window.removeEventListener('pagehide', save);
      leave(key);
    };
  }, [id, at]);
  useEffect(() => {
    const key = getTrail().here?.key;
    if (id !== null && label && key && getTrail().here?.id === id) nameStop(key, label);
  }, [id, label, at]);
}
