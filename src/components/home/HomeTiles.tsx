'use client';

import { useLayoutEffect, useMemo, useState } from 'react';
import type { Game } from '@/data/games';
import type { GameLive, Peek } from '@/lib/home';
import { ScrollRow } from '@/components/ScrollRow';
import { GameGem, StartGem } from './GameGem';
import { earlyDone } from './HomeEarly';
import { RECENT_GAMES } from './RememberGame';

export interface Tile { game: Game; peeks: Peek[]; live: GameLive }

/** Games before "All games". */
const FIRST = 5;

/** The new home's games (Build 37): the ones this device opened lately first, the last of them saying "Continue". */
export function HomeTiles({ tiles }: { tiles: Tile[] }) {
  const [recent, setRecent] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  // Before the browser paints, and again whenever the page is come back to.
  useLayoutEffect(() => {
    try {
      const ids: unknown = JSON.parse(localStorage.getItem(RECENT_GAMES) ?? '[]');
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading device storage after hydration
      if (Array.isArray(ids)) setRecent(ids.filter((id) => tiles.some((t) => t.game.id === id)));
    } catch { /* storage unavailable: the usual order */ }
    earlyDone();
  }, [tiles]);
  const ordered = useMemo(() => {
    const place = (t: Tile) => { const at = recent.indexOf(t.game.id); return at < 0 ? recent.length : at; };
    return [...tiles].sort((a, b) => place(a) - place(b));
  }, [tiles, recent]);
  return (
    <section aria-labelledby="games" className="mt-5 sm:mt-6">
      <h2 id="games" className="sr-only">Games</h2>
      {/* One row that swipes on a phone, so more games never push the conversations down. */}
      <div data-gems>
      <ScrollRow as="ul" className={`home-tiles${all ? ' home-tiles-all' : ''}`}>
        {ordered.slice(0, all ? undefined : FIRST).map((t) => (
          <li key={t.game.id} data-game-tile={t.game.id}><GameGem game={t.game} peeks={t.peeks} live={t.live} small back={t.game.id === recent[0]} /></li>
        ))}
        <li><StartGem small /></li>
      </ScrollRow>
      </div>
      {!all && tiles.length > FIRST && (
        <button type="button" onClick={() => setAll(true)} className="btn-quiet mx-auto mt-3 block rounded-full px-4 py-2 text-sm font-bold">All {tiles.length} games</button>
      )}
    </section>
  );
}
