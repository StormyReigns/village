'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Game } from '@/data/games';
import { findGames } from '@/lib/game-search';
import { GamePicture } from './home/GamePicture';
import { NoGameYet } from './home/Asks';

/** The front page's search box on screen, for the search icon in its header. Next keeps a page you left, hidden, so there can
 *  be another. */
export const findBox = () => [...document.querySelectorAll<HTMLInputElement>('[data-find-game]')].find((el) => el.offsetParent);

/**
 * The front page's search (docs/home.md). It finds games only, by name, short name, alias or initials ("oot", "fire emblem"; Matt,
 * 2026-12-25): what's inside a game is searched in that game. The results open as a panel under the box, over the page (Escape or the
 * X clears it). `wayOut`: it sits under the gems, so its words are for someone whose game isn't among them.
 */
export function GameBrowser({ games, wayOut = false }: { games: Game[]; wayOut?: boolean }) {
  const [q, setQ] = useState('');
  // Back from signing in to ask for a game (?q=<name>&ask=1, Build 20): the search filled in, and the ask sent.
  const [autoAsk, setAutoAsk] = useState(false);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const back = p.get('q');
    if (!back) return;
    setQ(back.slice(0, 80)); // eslint-disable-line react-hooks/set-state-in-effect -- read from the address once, after the page shows
    setAutoAsk(p.get('ask') === '1');
    const url = new URL(window.location.href);
    url.searchParams.delete('q');
    url.searchParams.delete('ask');
    window.history.replaceState(window.history.state, '', url);
  }, []);
  const found = useMemo(() => (q.trim() ? findGames(games, q) : []), [games, q]);

  const box = (
    <>
      <Search size={20} className="shrink-0 text-muted" aria-hidden="true" />
      <input
        data-find-game=""
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="w-full bg-transparent text-base text-ink outline-none placeholder:text-muted sm:text-lg"
        placeholder={wayOut ? ' ' : 'Find your game'}
        aria-label="Find your game"
      />
      {/* Not a placeholder: that can't have shorter words for a narrow box. */}
      {wayOut && <span aria-hidden="true" className="find-hint"><span>Don’t see your game? Find it or ask for it</span><span>Don’t see yours? Find it or ask</span></span>}
      {q && (
        <button onClick={() => setQ('')} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2" aria-label="Clear search">
          <X size={17} aria-hidden="true" />
        </button>
      )}
    </>
  );

  const results = q.trim() ? (
    <section aria-live="polite"
      className="pop absolute inset-x-0 top-full z-(--z-pop) mt-2 max-h-[70vh] overflow-y-auto rounded-3xl bg-card p-4 text-ink sm:p-5">
      <h2 className="font-display text-2xl">Results</h2>
      {/* No game by that name (Build 20): start it, or ask for it. */}
      {!found.length && q.trim().length >= 2 && <div className="mt-4"><NoGameYet name={q} autoAsk={autoAsk} /></div>}
      {found.length > 0 && (
        <ul className="mt-4 grid gap-3">
          {found.map((g) => (
            <li key={g.id}>
              <Link href={`/g/${g.id}`} className="surface lift flex items-center gap-4 rounded-2xl p-3">
                <GamePicture game={g} size="sm" className="aspect-[16/9] w-36 shrink-0 rounded-xl sm:w-40" />
                <span className="min-w-0">
                  <span className="block font-display text-lg leading-tight">{g.shortTitle}</span>
                  <span className="block text-sm text-muted">{g.genre} · {g.platform}</span>
                  <span className="mt-1.5 inline-flex text-sm font-bold">Open the app</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!found.length && q.trim().length < 2 && (
        <p className="mt-4 text-muted">Keep typing your game’s name.</p>
      )}
    </section>
  ) : null;

  return (
    <div className="relative" onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }}>
      <label className="surface relative flex w-full items-center gap-3 rounded-full px-5 py-3 shadow-[var(--shadow)] focus-within:ring-2 focus-within:ring-sky">
        {box}
      </label>
      {results}
    </div>
  );
}
