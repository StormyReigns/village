// The spot in a game's app a player was at (Build 3; the header's back arrow since Build 61), kept for this tab only: when they
// step back to it from a page outside the game (a profile, the Workshop, the inbox), the scroll is put back once the page has
// grown tall enough (BackSpot.tsx).

export interface Spot { href: string; label: string; y: number }

const SPOT = 'village:back-spot';
const RESTORE = 'village:back-restore';

const read = (key: string): Spot | null => {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Spot | null;
    return v && typeof v.href === 'string' && v.href.startsWith('/g/') && typeof v.y === 'number' ? v : null;
  } catch { return null; }
};
const write = (key: string, v: Spot | null) => {
  try { if (v) sessionStorage.setItem(key, JSON.stringify(v)); else sessionStorage.removeItem(key); } catch { /* storage unavailable */ }
};

export const readSpot = () => read(SPOT);
export const saveSpot = (s: Spot) => write(SPOT, s);
/** Asks the game's page to put the scroll back when it opens at this spot. */
export const askRestore = (s: Spot) => write(RESTORE, s);
/** The scroll to put back, if the page now open is the spot that asked for it. It stays asked until done
 *  (doneRestore), so a page that restarts while it loads still finds it. */
export function wantedRestore(href: string): number | null {
  const r = read(RESTORE);
  return r && r.href === href ? r.y : null;
}
export const doneRestore = () => write(RESTORE, null);

/** "Gladiator" from "Gladiator · Fortune's Weave · Village"; "Fortune's Weave" from "Fortune's Weave · Village". */
export function spotLabel(title: string) {
  const parts = title.split(' · ').filter((p) => p && p !== 'Village');
  return parts[0] ?? 'the game';
}
