// "‹ Back to …" (Build 3, 2026-12-19): the spot in a game's app a player was at, kept for this tab only, so a
// Village-level page they reached from it (a profile, the Workshop, the inbox) can take them back there, scroll
// included. Opened directly, a tab has no spot, and no pill shows.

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

/** A game's app page (where spots are kept), not a Village-level one: /g/<game>/… but not its Workshop. */
export function isGameApp(path: string) {
  const [, g, , third] = path.split('/');
  return g === 'g' && third !== 'workshop';
}

/** "Gladiator" from "Gladiator · Fortune's Weave · Village"; "Fortune's Weave" from "Fortune's Weave · Village". */
export function spotLabel(title: string) {
  const parts = title.split(' · ').filter((p) => p && p !== 'Village');
  return parts[0] ?? 'the game';
}
