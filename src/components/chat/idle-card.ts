'use client';

import { useEffect } from 'react';
import { AVATAR_CARD } from '@/lib/avatar-card';
import { claimHint, hintBusyMs } from '@/components/useHint';

// Which avatar's card is out (Build 33, docs/forums.md, "Idle avatar card"): one for the whole page, so there are never
// two. It comes out by a tap, or by itself once nothing has been scrolled, typed or touched for a while: then it's the
// author of the message nearest the middle of the screen, once per person per visit to the chat, and never your own.

export type CardWay = 'idle' | 'tap';
interface Out { avatar: string; way: CardWay; leaving: boolean }

let out: Out | null = null;
let hide: ReturnType<typeof setTimeout> | undefined;
const heard = new Set<() => void>();
const set = (next: Out | null) => { out = next; heard.forEach((f) => f()); };
export const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
/** How this avatar's card stands: out by itself, out by a tap, sliding back ('leaving'), or not out (null). */
export const stateOf = (avatar: string) => (out?.avatar !== avatar ? null : out.leaving ? 'leaving' : out.way);

export function openCard(avatar: string, way: CardWay) {
  clearTimeout(hide);
  set({ avatar, way, leaving: false });
  hide = setTimeout(function back() {
    // Being pointed at, or reached with the keyboard: it waits.
    if (document.querySelector('[data-avatar-card]')?.matches(':hover, :focus-within')) hide = setTimeout(back, 1000);
    else closeCard();
  }, AVATAR_CARD.showMs);
}
/** Slides back into the avatar. `now`: gone at once (its message left the page). */
export function closeCard(now = false) {
  if (!out || (out.leaving && !now)) return;
  clearTimeout(hide);
  if (now) { set(null); return; }
  set({ ...out, leaving: true });
  hide = setTimeout(() => set(null), AVATAR_CARD.slideMs);
}

/** What the watcher knows of an avatar on the page. `any`: whether there's something to show (undefined: not known yet). */
export interface AvatarInfo { avatar: string; person: string; any: boolean | undefined }
export const avatars = new Map<Element, AvatarInfo>();

// Open chats, each with the people whose cards were out this visit.
const visits = new Set<{ chat: string; seen: Set<string> }>();
const visitOf = (el: Element) => {
  const chat = el.closest<HTMLElement>('[data-chat-list]')?.dataset.chatList;
  return [...visits].find((v) => v.chat === chat);
};
/** Their card has been out in this chat. */
export const sawCard = (el: Element, person: string) => { visitOf(el)?.seen.add(person); };

const clamp = (n: number, a: number, b: number) => Math.min(Math.max(n, a), b);

/** The message nearest the middle of the screen, in any open chat. */
function middleMessage(): HTMLElement | null {
  const mx = window.innerWidth / 2, my = (window.visualViewport?.height ?? window.innerHeight) / 2;
  let best: HTMLElement | null = null, far = Infinity;
  for (const list of document.querySelectorAll<HTMLElement>('[data-chat-list]')) {
    if (!visitOf(list) || !list.checkVisibility()) continue;
    const l = list.getBoundingClientRect();
    for (const el of list.querySelectorAll<HTMLElement>(':scope > [data-message]')) {
      const r = el.getBoundingClientRect(), top = Math.max(r.top, l.top), bottom = Math.min(r.bottom, l.bottom);
      if (bottom <= top) continue;
      const d = Math.hypot(mx - clamp(mx, r.left, r.right), my - clamp(my, top, bottom));
      if (d < far) { far = d; best = el; }
    }
  }
  return best;
}

/** The avatar a message goes by: its own, or the one at the top of its author's turn. */
function avatarFor(message: HTMLElement): HTMLElement | null {
  let el: Element | null = message;
  while (el instanceof HTMLElement && el.dataset.grouped !== undefined) {
    do el = el.previousElementSibling; while (el && !(el as HTMLElement).dataset.message);
  }
  return el?.querySelector<HTMLElement>('[data-avatar]') ?? null;
}

let timer: ReturnType<typeof setTimeout> | undefined;
function wait() {
  clearTimeout(timer);
  timer = setTimeout(look, AVATAR_CARD.idleMs);
}
function look() {
  if (document.visibilityState !== 'visible' || matchMedia('(prefers-reduced-motion: reduce)').matches || out) return;
  // A menu or picker is open over the chat.
  if ([...document.querySelectorAll('.skin-portal [role="dialog"]')].some((d) => d.checkVisibility())) return;
  // Two things never move at once: a hint that's showing goes first.
  const busy = hintBusyMs();
  if (busy > 0) { timer = setTimeout(look, busy + 400); return; }
  const message = middleMessage(), el = message && avatarFor(message), info = el && avatars.get(el);
  if (!el || !info || visitOf(el)?.seen.has(info.person)) return;
  if (info.any === undefined) { timer = setTimeout(look, 500); return; }
  // In view, with nothing over it (a sheet, the chat's header).
  const r = el.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (!info.any || !top || !el.contains(top)) return;
  sawCard(el, info.person);
  claimHint(AVATAR_CARD.showMs + AVATAR_CARD.slideMs);
  openCard(info.avatar, 'idle');
}
const scrolled = (e: Event) => {
  const t = e.target;
  // The chat, or what it's in: a phone's Page bar gliding by itself isn't the player.
  if (!(t instanceof Document) && !(t instanceof Element && (t.closest('[data-chat-list]') || t.querySelector('[data-chat-list]')))) return;
  closeCard();
  wait();
};
const TOUCHED = ['pointerdown', 'touchstart', 'touchend', 'keydown', 'input', 'wheel'] as const;
const quiet = { capture: true, passive: true };
function start() {
  TOUCHED.forEach((ev) => window.addEventListener(ev, wait, quiet));
  window.addEventListener('scroll', scrolled, quiet);
  document.addEventListener('visibilitychange', wait);
}
function stop() {
  clearTimeout(timer);
  TOUCHED.forEach((ev) => window.removeEventListener(ev, wait, quiet));
  window.removeEventListener('scroll', scrolled, quiet);
  document.removeEventListener('visibilitychange', wait);
}

/** An open chat whose avatars may show their cards. `chat`: its list's name (data-chat-list). `on`: it has loaded, and
 *  who's reading is known (so their own messages are). */
export function useIdleCards(chat: string, on: boolean) {
  useEffect(() => {
    if (!on) return;
    const visit = { chat, seen: new Set<string>() };
    if (!visits.size) start();
    visits.add(visit);
    wait();
    return () => { visits.delete(visit); if (!visits.size) stop(); };
  }, [chat, on]);
}
