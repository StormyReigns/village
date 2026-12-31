'use client';

import { Fragment, useLayoutEffect, useMemo, useState } from 'react';
import type { Game } from '@/data/games';
import type { GameLive, Peek } from '@/lib/home';
import { ScrollRow } from '@/components/ScrollRow';
import { GameGem, PinnedGem, PinnedStart, StartGem } from './GameGem';
import { earlyDone } from './HomeEarly';
import { RECENT_GAMES } from './RememberGame';

export interface Tile { game: Game; peeks: Peek[]; live: GameLive }

/** Games before "All games". */
const FIRST = 5;
/** "Your game next?" is always this gem in the row, on a phone's first screen however many games there are (Matt, 2026-12-30). */
const START_AT = 2;

/** The new home's games (Build 37): the ones this device opened lately first, the last of them saying "Continue". On a phone the same
 *  games again, small, in the row that stays once these have scrolled away (Build 79, FindPin.tsx): every one of them, in the same order. */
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
  const row = ordered.slice(0, all ? undefined : FIRST);
  const start = <li data-start-tile><StartGem small /></li>;
  return (
    <section aria-labelledby="games">
      <h2 id="games" className="sr-only">Games</h2>
      {/* One row that swipes on a phone, so more games never push the conversations down. */}
      <div data-gems>
      <ScrollRow as="ul" className={`home-tiles${all ? ' home-tiles-all' : ''}`}>
        {row.map((t, i) => (
          <Fragment key={t.game.id}>
            {i === START_AT && start}
            <li data-game-tile={t.game.id}><GameGem game={t.game} peeks={t.peeks} live={t.live} small back={t.game.id === recent[0]} /></li>
          </Fragment>
        ))}
        {row.length <= START_AT && start}
      </ScrollRow>
      </div>
      {!all && tiles.length > FIRST && (
        <button type="button" onClick={() => setAll(true)} className="btn-quiet relative mx-auto mt-3 block rounded-full px-4 py-2 text-sm font-bold">All {tiles.length} games</button>
      )}
      {/* Always drawn, and out of the page's flow, so nothing moves as it shows (globals.css, "gem-pins"). */}
      <div data-gem-pins className="gem-pins">
        <ScrollRow as="ul" label="Every game" progress={false} className="flex gap-0.5">
          {ordered.map((t, i) => (
            <Fragment key={t.game.id}>
              {i === START_AT && <li><PinnedStart /></li>}
              <li data-gem-pin={t.game.id}><PinnedGem game={t.game} peek={t.peeks[0]} back={t.game.id === recent[0]} /></li>
            </Fragment>
          ))}
          {ordered.length <= START_AT && <li><PinnedStart /></li>}
        </ScrollRow>
      </div>
    </section>
  );
}
