// Which side of the phone's bottom bar the smart Home button sits on (Build 23, docs/home-button.md). Right by
// default. Saved on this device (localStorage) and, when signed in, on the account: in the sign-in's own settings
// (Supabase's user metadata, which a player can always change for themselves), so no table or migration is needed.
// The bar carries the choice as data-home-side and CSS places the button, so it never jumps: on a full page load a
// tiny script in the server's HTML sets it before the bar is drawn (HOME_SIDE_JS).

import { browserClient } from '@/lib/supabase/browser';

export type HomeSide = 'left' | 'right';
export const HOME_SIDE_DEFAULT: HomeSide = 'right';
export const HOME_SIDE_KEY = 'village:home-side';
/** The key in the account's user metadata. */
export const HOME_SIDE_META = 'home_side';

export const isHomeSide = (v: unknown): v is HomeSide => v === 'left' || v === 'right';

/** Runs in the server's HTML as the bar's first child: puts this device's choice on the bar before it's drawn. */
export const HOME_SIDE_JS = `(function(){try{var v=localStorage.getItem(${JSON.stringify(HOME_SIDE_KEY)});`
  + `if(v==='left'||v==='right')document.currentScript.parentNode.setAttribute('data-home-side',v)}catch(e){}})()`;

let side: HomeSide | null = null;
const listeners = new Set<() => void>();

function device(): HomeSide {
  try {
    const v = localStorage.getItem(HOME_SIDE_KEY);
    return isHomeSide(v) ? v : HOME_SIDE_DEFAULT;
  } catch { return HOME_SIDE_DEFAULT; }
}

export function getHomeSide(): HomeSide {
  return (side ??= device());
}
export const getServerHomeSide = (): HomeSide => HOME_SIDE_DEFAULT;

export function subscribeHomeSide(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function apply(next: HomeSide) {
  side = next;
  try { localStorage.setItem(HOME_SIDE_KEY, next); } catch { /* this visit only */ }
  listeners.forEach((fn) => fn());
}

/** The player picked a side: this device, and their account when signed in. */
export async function setHomeSide(next: HomeSide) {
  apply(next);
  const db = browserClient();
  if (!db) return;
  try {
    const { data } = await db.auth.getSession();
    if (data.session && data.session.user.user_metadata?.[HOME_SIDE_META] !== next) {
      await db.auth.updateUser({ data: { [HOME_SIDE_META]: next } });
    }
  } catch { /* kept on this device */ }
}

let synced = false;
/** Once a visit: a signed-in player's account choice wins over this device's (they picked it on another phone). */
export async function syncHomeSide() {
  if (synced) return;
  synced = true;
  const db = browserClient();
  if (!db) return;
  try {
    const { data } = await db.auth.getSession();
    const saved = data.session?.user.user_metadata?.[HOME_SIDE_META];
    if (isHomeSide(saved) && saved !== getHomeSide()) apply(saved);
  } catch { /* this device's choice stands */ }
}
