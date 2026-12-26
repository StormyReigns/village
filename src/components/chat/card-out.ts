import { AVATAR_CARD } from '@/lib/avatar-card';

// Which avatar's card is out (docs/forums.md, "Avatar card"): one for the whole page, so there are never two. Only a tap on
// a name or an avatar brings it out (Matt, 2026-12-24: coming out by itself, it covered what he was reading).

interface Out { card: string; leaving: boolean }

let out: Out | null = null;
let hide: ReturnType<typeof setTimeout> | undefined;
const heard = new Set<() => void>();
const set = (next: Out | null) => { out = next; heard.forEach((f) => f()); };
export const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
/** How this card stands: out, sliding back ('leaving'), or not out (null). */
export const stateOf = (card: string) => (out?.card !== card ? null : out.leaving ? 'leaving' : 'out');

export function openCard(card: string) {
  clearTimeout(hide);
  set({ card, leaving: false });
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
/** A tap on the name or the avatar: out, or back in. */
export const toggleCard = (card: string) => { if (stateOf(card) === 'out') closeCard(); else openCard(card); };
