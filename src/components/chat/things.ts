'use client';

import { useEffect, useState } from 'react';
import { useGames } from '@/components/GamesProvider';
import { spoilersOn } from '@/components/usePlayerPrefs';
import { findThings, mixThings, PICK_ROWS, type GameThing, type PickThing } from '@/lib/thing-search';

/** How long the typing stops before the other games are asked. */
export const PAUSE_MS = 200;

/**
 * The rows for the "#" being typed (null: none is). This game's come from what the page already has (`mine`), at once; the
 * other games', and any of this game's the page doesn't have, in one question a moment after the typing stops.
 * `builders`: the Workshop, which shows its game's spoilers everywhere.
 */
export function usePickThings(query: string | null, game: string, mine: PickThing[], builders = false): GameThing[] {
  const games = useGames();
  const q = query?.trim().replace(/\s+/g, ' ').toLowerCase() ?? '';
  const [found, setFound] = useState<{ q: string; things: GameThing[] } | null>(null);
  // Nothing was called "1 tip", so "1 tip for the boss" needn't be asked: it's a sentence, not a name.
  const known = Boolean(found && (found.q === q || (!found.things.length && q.startsWith(`${found.q} `))));
  useEffect(() => {
    if (!q || known) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      const open = games.map((g) => g.id).filter((id) => (builders && id === game) || spoilersOn(id));
      try {
        const res = await fetch(`/api/things?${new URLSearchParams({ q, ...(game ? { game } : {}), ...(open.length ? { spoilers: open.join() } : {}) })}`, { signal: stop.signal });
        if (res.ok) setFound({ q, things: await res.json() as GameThing[] });
      } catch { /* typed on, or offline: this game's are still there */ }
    }, PAUSE_MS);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [q, known, game, games, builders]);

  if (query === null) return [];
  const here = mine.map((t) => ({ ...t, game }));
  // Only "#": this game's Blocks, to start from.
  if (!q) return here.filter((t) => t.block).slice(0, PICK_ROWS);
  const shown = (t: GameThing) => (builders && t.game === game) || spoilersOn(t.game);
  const own = findThings(here, q, shown), had = new Set(own.map((t) => t.key));
  // While the next answer is on its way, the last one narrows with the typing.
  const last = found && q.startsWith(found.q) ? findThings(found.things, q, shown) : null;
  return mixThings([...own, ...(last ?? []).filter((t) => t.game === game && !had.has(t.key))], last && last.filter((t) => t.game !== game));
}
