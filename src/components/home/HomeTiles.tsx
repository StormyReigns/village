'use client';

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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

/** The games, the ones this device opened lately first, and which those are. */
function useOrdered(tiles: Tile[]): { ordered: Tile[]; last?: string } {
  const [recent, setRecent] = useState<string[]>([]);
  // Before the browser paints, and again whenever the page is come back to.
  useLayoutEffect(() => {
    try {
      const ids: unknown = JSON.parse(localStorage.getItem(RECENT_GAMES) ?? '[]');
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading device storage after hydration
      if (Array.isArray(ids)) setRecent(ids.filter((id) => tiles.some((t) => t.game.id === id)));
    } catch { /* storage unavailable: the usual order */ }
  }, [tiles]);
  const ordered = useMemo(() => {
    const place = (t: Tile) => { const at = recent.indexOf(t.game.id); return at < 0 ? recent.length : at; };
    return [...tiles].sort((a, b) => place(a) - place(b));
  }, [tiles, recent]);
  return { ordered, last: recent[0] };
}

/** The new home's games (Build 37): the ones this device opened lately first, the last of them saying "Continue". On a phone the same
 *  games again, small, in the row that stays once these have scrolled away (Build 79, FindPin.tsx): every one of them, in the same order. */
export function HomeTiles({ tiles }: { tiles: Tile[] }) {
  const [all, setAll] = useState(false);
  const { ordered, last } = useOrdered(tiles);
  useLayoutEffect(() => { earlyDone(); }, [tiles]);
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
            <li data-game-tile={t.game.id}><GameGem game={t.game} peeks={t.peeks} live={t.live} small back={t.game.id === last} /></li>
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
              <li data-gem-pin={t.game.id}><PinnedGem game={t.game} peek={t.peeks[0]} back={t.game.id === last} /></li>
            </Fragment>
          ))}
          {ordered.length <= START_AT && <li><PinnedStart /></li>}
        </ScrollRow>
      </div>
    </section>
  );
}

/** A game's room in the column, and what's above and under its games: the header, and "Your game next?", "All games" and the links. */
const ROW_PX = 62, ROOM_PX = 100 + 62 + 48 + 130;

/** On a wide screen, the games again, small, at the left of the conversations once the big ones have scrolled away (Build 92, docs/home.md, "On a
 *  wide screen"): as many as fit, then "All games", which opens the rest in the same place. `links`: what
 *  a footer would have, under them. */
export function GamesColumn({ tiles, links }: { tiles: Tile[]; links?: ReactNode }) {
  const { ordered, last } = useOrdered(tiles);
  const [fit, setFit] = useState(tiles.length), [all, setAll] = useState(false), [past, setPast] = useState(false);
  const foot = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const size = () => setFit(Math.max(3, Math.floor((window.innerHeight - ROOM_PX) / ROW_PX)));
    size();
    window.addEventListener('resize', size);
    // Everything lower than the header counts as seen, so one long jump can't be missed.
    const stage = document.querySelector('.find-stage');
    // A busy browser hands over several reports at once, oldest first: the last is how it stands.
    // A page too short to scroll that far shows them at its end, since the links are nowhere else.
    let gone = false, ended = false;
    const io = new IntersectionObserver((seen) => { gone = !seen.at(-1)!.isIntersecting; setPast(gone || ended); }, { rootMargin: '-100px 0px 99999px' });
    const end = new IntersectionObserver((seen) => { ended = seen.at(-1)!.isIntersecting; setPast(gone || ended); });
    if (stage) io.observe(stage);
    if (foot.current) end.observe(foot.current);
    return () => { window.removeEventListener('resize', size); io.disconnect(); end.disconnect(); };
  }, []);
  const cut = !all && ordered.length > fit;
  return (
    <div className="home-left">
      <div data-games-column inert={!past} className={'home-side games-column' + (past ? ' games-past' : '')}>
      <nav aria-label="Games">
        <ul>
          {ordered.slice(0, cut ? fit : undefined).map((t) => (
            <li key={t.game.id}><PinnedGem game={t.game} peek={t.peeks[0]} back={t.game.id === last} line={t.game.id === last ? 'Continue' : `${t.live.entries.toLocaleString('en-US')} ${t.live.entries === 1 ? 'entry' : 'entries'}`} /></li>
          ))}
          <li><PinnedStart line="Start it" /></li>
        </ul>
        {cut && <button type="button" onClick={() => setAll(true)} className="btn-quiet mt-1 rounded-full px-4 py-2 text-sm font-bold">All {ordered.length} games</button>}
      </nav>
      {links}
      </div>
      <span ref={foot} aria-hidden="true" className="absolute bottom-0 h-px w-px" />
    </div>
  );
}
