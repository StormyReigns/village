'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Game } from '@/data/games';
import { initials } from './app/entries';
import { rank } from '@/lib/search';
import { findGames, isShort, matchGames, nameStartsWith } from '@/lib/game-search';
import { Continue, useLastGame } from './home/Continue';
import { GamePicture } from './home/GamePicture';
import { NoGameYet } from './home/Asks';

/** Something inside a game's app that the home search can find ("goliath" → Fortune's Weave › Goliath). */
export interface EntryHit { key: string; game: string; name: string; where: string; href: string; text: string }

/** The new home's search box on screen, for the search icon in its header. Next keeps a page you left, hidden, so there can
 *  be another. */
export const findBox = () => [...document.querySelectorAll<HTMLInputElement>('[data-find-game]')].find((el) => el.offsetParent);

const gameText = (g: Game) => ({ name: `${g.title} ${g.shortTitle} ${(g.aliases ?? []).join(' ')}`, text: `${g.genre} ${g.platform}` });

/**
 * The front page's search (docs/home.md): finding your game comes first. A game its names, aliases or initials match
 * ("oot", "fire emblem") is the first result; then what's inside the games. Searches of 3 letters or fewer only show
 * entries whose name starts with them, so near-misses don't crowd the game out. With the box empty, the row under it
 * has "Back to …" for a returning player and the other games' names, each opening its app.
 *
 * `banner` (Build 19): in the front page's banner the box fills its column, the chips keep to one line, and the
 * results open as a panel under the box, over the page (Escape or the X clears it). The finding is the same.
 *
 * `home` (Build 37): the new home's, the banner's without the chips (its tiles are right under it). It finds games only,
 * by name, short name or alias (Matt, 2026-12-25): what's inside a game is searched in that game.
 * `wayOut`: it sits under the gems, so its words are for someone whose game isn't among them.
 */
export function GameBrowser({ games, entries = [], home = false, banner = home, wayOut = false }: { games: Game[]; entries?: EntryHit[]; banner?: boolean; home?: boolean; wayOut?: boolean }) {
  const [q, setQ] = useState('');
  const [going, setGoing] = useState<string | null>(null);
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
  const short = isShort(q);
  const found = useMemo(() => {
    if (!q.trim()) return [];
    if (home) return findGames(games, q);
    const named = matchGames(games, q);
    // A longer search may also mean a genre or a game's name misspelled ("tactics", "ocarna").
    return short ? named : [...named, ...rank(games, q, gameText).filter((g) => !named.includes(g))];
  }, [games, q, short, home]);
  const inside = useMemo(() => {
    if (q.trim().length < 2) return [];
    return rank(short ? entries.filter((h) => nameStartsWith(h.name, q)) : entries, q, (h) => h).slice(0, 8);
  }, [entries, q, short]);
  const shortGames = useMemo(() => games.map((g) => ({ id: g.id, shortTitle: g.shortTitle })), [games]);
  const last = useLastGame(shortGames);
  // The games to try: the most popular, leaving out the one "Back to" already offers.
  const tries = games.filter((g) => g.id !== last?.id).slice(0, banner ? 3 : 4);

  // The chips under the banner's search keep to one line (Build 20): any that would wrap are hidden, "Try" going with
  // its first game, so a narrow phone shows "Back to …" alone rather than a second line.
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = row.current;
    if (!banner || !el) return;
    const fit = () => {
      const kids = [...el.children] as HTMLElement[];
      kids.forEach((k) => { k.style.display = ''; });
      const top = kids[0]?.offsetTop ?? 0;
      kids.forEach((k) => { if (k.offsetTop > top + 2) k.style.display = 'none'; });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [banner, last, q, tries.length]);

  const box = (
    <>
      <Search size={20} className="shrink-0 text-muted" aria-hidden="true" />
      <input
        data-find-game={home ? '' : undefined}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="w-full bg-transparent text-base text-ink outline-none placeholder:text-muted sm:text-lg"
        placeholder={wayOut ? ' ' : home ? 'Find your game' : banner ? 'Find your game, or anything in it' : 'Find a game, or anything in one'}
        aria-label={home ? 'Find your game' : 'Search games and everything in them'}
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

  const chips = (
    <>
      <Continue last={last} />
      {!q && tries.length > 0 && (
        <>
          {/* "Try" stays with its first game, so it never sits alone at the end of a line. */}
          <span className="inline-flex items-center gap-2">
            <span className="text-muted">Try</span>
            <TryChip g={tries[0]} />
          </span>
          {tries.slice(1).map((g) => <TryChip key={g.id} g={g} />)}
        </>
      )}
    </>
  );

  const results = q.trim() ? (
    <section aria-live="polite"
      className={banner ? 'pop absolute inset-x-0 top-full z-(--z-pop) mt-2 max-h-[70vh] overflow-y-auto rounded-3xl bg-card p-4 text-ink sm:p-5' : 'mt-6'}>
      <h2 className="font-display text-2xl">Results</h2>
      {/* No game by that name (Build 20): start it, or ask for it. What's inside the other games still shows below. */}
      {!found.length && q.trim().length >= 2 && <div className="mt-4"><NoGameYet name={q} autoAsk={autoAsk} /></div>}
      {found.length > 0 && (
        <ul className={'mt-4 grid gap-3 ' + (home ? '' : 'sm:grid-cols-2')}>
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
      {inside.length > 0 && (
        <>
          <h3 className="mt-6 text-sm font-bold uppercase tracking-wide text-muted">Inside the games</h3>
          <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {inside.map((h) => (
              <li key={h.key}>
                {/* Lights up the moment it's tapped, so a slow phone still shows something happened. */}
                <Link href={h.href} onClick={() => setGoing(h.key)}
                  className={'surface lift flex items-center gap-3 rounded-2xl p-3 ' + (going === h.key ? 'animate-pulse bg-card-2' : '')}>
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card-2 font-display text-sm text-ink ring-1 ring-line">{initials(h.name)}</span>
                  <span className="min-w-0">
                    <span className="block font-bold leading-tight">{h.name}</span>
                    <span className="block truncate text-sm text-muted">{h.game} › {h.where}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {!found.length && !inside.length && q.trim().length < 2 && (
        <p className="mt-4 text-muted">{home ? 'Keep typing your game’s name.' : 'Keep typing: a game’s name, or a name you saw in the game.'}</p>
      )}
    </section>
  ) : null;

  if (banner) {
    return (
      <div className="relative" onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }}>
        <label className="surface relative flex w-full items-center gap-3 rounded-full px-5 py-3 shadow-[var(--shadow)] focus-within:ring-2 focus-within:ring-sky">
          {box}
        </label>
        {/* One line of chips, kept at its height so nothing jumps when "Back to …" fills in. */}
        {!home && <div ref={row} data-chips className="mt-2.5 flex h-9 flex-wrap items-center gap-2 overflow-hidden text-sm">{chips}</div>}
        {results}
      </div>
    );
  }

  return (
    <>
      {/* Half over the banner above it (the front page header), floating with a shadow. */}
      <label className="surface pop relative z-10 mx-auto -mt-[30px] flex max-w-2xl items-center gap-3 rounded-full px-5 py-3.5 focus-within:ring-2 focus-within:ring-sky sm:-mt-[32px]">
        {box}
      </label>

      {/* One row under the search, kept at its height so nothing below jumps when "Back to …" fills in. */}
      <div className="mt-3 flex min-h-9 flex-wrap items-center justify-center gap-2 text-sm">{chips}</div>

      {results}
    </>
  );
}

function TryChip({ g }: { g: Game }) {
  return <Link href={`/g/${g.id}`} className="rounded-full bg-card px-3 py-1.5 font-bold text-ink ring-1 ring-line hover:ring-ink">{g.shortTitle}</Link>;
}
