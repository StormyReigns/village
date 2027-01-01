import { claim, hasSignIn, shelfKey } from './shelf.ts';

// Whose shelf this tab reads and writes (src/lib/shelf.ts): the account signed in, or none. The last one is remembered, so a page shows a player's
// own things at once, and with no signal too, when the sign-in is there but can't be renewed. useVillager.ts says when it changes.

const KEY = 'village:whose';
/** On this device when whoever's signed in follows no chat: the header's bubble says so (badge.ts), and the forum home holds less room (first-draw.ts). */
export const YOURS_NONE = 'village:yours-none';
/** Someone signed in or out: what's on screen comes from another shelf now. */
const listeners = new Set<() => void>();
let who: string | null | undefined;

const stillIn = () => { try { return hasSignIn(document.cookie); } catch { return false; } };
const shelve = (me: string | null) => { try { claim(localStorage, me); } catch { /* storage unavailable or full: it stays where it is, and the next page tries again */ } };

/** Whose things are on screen; null when signed out (and on the server). Held by this tab, so another tab's sign-in never mixes two people's lists. */
export function whose(): string | null {
  if (typeof window === 'undefined') return null;
  if (who === undefined) {
    who = null;
    if (stillIn()) { try { who = localStorage.getItem(KEY) || null; } catch { /* storage unavailable */ } } else shelve(null);
  }
  return who;
}
/** Who's signed in is known. `kept`: nobody could be confirmed, but the sign-in is still in the browser if it was. */
export function setWhose(me: string | null, kept = false) {
  if (!me && kept && stillIn()) return;
  const was = whose();
  try { if (me) localStorage.setItem(KEY, me); else localStorage.removeItem(KEY); } catch { /* this tab knows */ }
  shelve(me);
  who = me;
  if (was !== me) listeners.forEach((fn) => fn());
}
export function onWhose(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
/** A key on the shelf in use. */
export const mine = (key: string) => shelfKey(key, whose());
