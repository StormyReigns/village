import type { ReactNode } from 'react';
import type { Game } from '@/data/games';
import { GameBrowser } from '@/components/GameBrowser';
import { FindPin } from './FindPin';
import { WhatLine } from './WhatLine';

/** What the stage leads with. The gems while they nearly all fit; the search once there are many games (Matt, 2026-12-30). */
export type FindFirst = 'games' | 'search';

/** "Find your game here" (docs/home.md): one dark stage under the header with what Village is, the games as gems and the
 *  search. `first` is the only thing that sets their order, and the search's words go with it. On a phone its foot stays under the
 *  header as the page scrolls: small gems and this same search (Build 79, FindPin). Only with the search last. */
export function HomeFind({ games, gems, first = 'games' }: { games: Game[]; gems: ReactNode; first?: FindFirst }) {
  const search = <div key="search" className="find-search"><GameBrowser home wayOut={first === 'games'} games={games} /></div>;
  const row = <div key="gems" className="min-w-0">{gems}</div>;
  return (
    <>
      <section aria-label="Find your game" data-first={first} className="find-stage">
        <div className="find-in mx-auto w-full max-w-3xl px-4 sm:px-6">
          <WhatLine />
          {first === 'games' ? [row, search] : [search, row]}
        </div>
      </section>
      {first === 'games' && <FindPin />}
    </>
  );
}

/** The gems' room while they're on their way, so nothing under them moves. */
export function GemsRoom({ count }: { count: number }) {
  return (
    <div aria-hidden="true" className="overflow-hidden">
      <div className="home-tiles">
        {Array.from({ length: Math.min(5, count) + 1 }, (_, i) => (
          <div key={i} className="invisible"><span className="gem block"><span className="gem-ghost" /></span><span className="gem-label gem-strip"><span className="gem-name font-display">&nbsp;</span><span>&nbsp;</span></span></div>
        ))}
      </div>
    </div>
  );
}
