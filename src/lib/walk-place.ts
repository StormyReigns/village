// Where a player is in a walkthrough (docs/blocks/guides.md, "Walkthroughs"): the step they were reading, kept on this device, and
// when "Back to step 7" shows. Steps are named by their id, so a place holds when steps are added or moved.

/** `place`: the step kept for next time. `offer`: the one "Back to" leads to. `read`: steps read since landing somewhere else. */
export interface WalkPlace { place: string | null; offer: string | null; read: number }

/** Steps read in a row past the offered one before the place moves on. A look around isn't reading. */
export const READ_ON = 3;

/** Opening the walkthrough, at the top or at a linked step (`at`): the kept place is offered, unless this is it or it's the first step. */
export function arrive(steps: string[], kept: string | null, at: string | null): WalkPlace {
  const place = kept && steps.includes(kept) ? kept : null;
  return { place, offer: place && place !== steps[0] && place !== at ? place : null, read: 0 };
}
/** Jumping somewhere from `from`: that's what "Back to" leads to, unless one is already offered. */
export function jumped(steps: string[], p: WalkPlace, from: string | null, to: string): WalkPlace {
  const offer = p.offer ?? (from !== steps[0] && from !== to ? from : null);
  return { place: p.place ?? offer, offer: offer === to ? null : offer, read: 0 };
}
/** Stopped at a step while scrolling. */
export function stoppedAt(steps: string[], p: WalkPlace, id: string): WalkPlace {
  const i = steps.indexOf(id);
  if (i < 0) return p;
  if (!p.offer || p.offer === id) return { place: id, offer: null, read: 0 };
  const read = p.read + 1;
  return read >= READ_ON && i > steps.indexOf(p.offer) ? { place: id, offer: null, read: 0 } : { ...p, read };
}

const KEEP = 60;
const keyOf = (gameId: string) => `village:${gameId}:walk-places`;
type Kept = [guide: string, step: string][];
function readAll(gameId: string): Kept {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(keyOf(gameId)) ?? '[]');
    return Array.isArray(list) ? list.filter((x): x is Kept[number] => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string') : [];
  } catch { return []; }
}
/** `guide`: "block.entry". */
export const keptPlace = (gameId: string, guide: string) => readAll(gameId).find(([g]) => g === guide)?.[1] ?? null;
export function keepPlace(gameId: string, guide: string, step: string) {
  try { localStorage.setItem(keyOf(gameId), JSON.stringify([[guide, step], ...readAll(gameId).filter(([g]) => g !== guide)].slice(0, KEEP))); } catch { /* storage unavailable: not kept */ }
}
