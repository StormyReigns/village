'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { Game } from '@/data/games';
import { GameCover } from './GameCover';
import { initials } from './app/entries';
import { rank } from '@/lib/search';
import { Continue } from './home/Continue';

/** Something inside a game's app that the home search can find ("goliath" → Fortune's Weave › Goliath). */
export interface EntryHit { key: string; game: string; name: string; where: string; href: string; text: string }

const gameText = (g: Game) => ({ name: `${g.title} ${g.shortTitle}`, text: `${g.genre} ${g.platform}` });

/**
 * The front page's search: games by name or genre, and everything inside their apps. Under it,
 * "Back to …" for a returning player, and a few real names to try, so a first-time visitor sees
 * at once that it reaches inside the games. Results sit above the rest of the page, which stays put.
 */
export function GameBrowser({ games, entries = [], examples = [] }: { games: Game[]; entries?: EntryHit[]; examples?: string[] }) {
  const [q, setQ] = useState('');
  const [going, setGoing] = useState<string | null>(null);
  const found = useMemo(() => (q.trim() ? rank(games, q, gameText) : []), [games, q]);
  const inside = useMemo(() => (q.trim().length >= 2 ? rank(entries, q, (h) => h).slice(0, 8) : []), [entries, q]);
  const short = useMemo(() => games.map((g) => ({ id: g.id, shortTitle: g.shortTitle })), [games]);

  return (
    <>
      {/* Half over the banner above it (the front page header), floating with a shadow. */}
      <label className="surface pop relative z-10 mx-auto -mt-[30px] flex max-w-2xl items-center gap-3 rounded-full px-5 py-3.5 focus-within:ring-2 focus-within:ring-sky sm:-mt-[32px]">
        <Search size={20} className="shrink-0 text-muted" aria-hidden="true" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-full bg-transparent text-base outline-none placeholder:text-muted sm:text-lg"
          placeholder="Find a game, or anything in one"
          aria-label="Search games and everything in them"
        />
        {q && (
          <button onClick={() => setQ('')} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2" aria-label="Clear search">
            <X size={17} aria-hidden="true" />
          </button>
        )}
      </label>

      {/* One row under the search, so nothing below jumps when "Back to …" fills in. */}
      <div className="mt-3 flex min-h-9 flex-wrap items-center justify-center gap-2 text-sm">
        <Continue games={short} />
        {examples.length > 0 && (
          <>
            <span className="text-muted">Try</span>
            {examples.map((x) => (
              <button key={x} type="button" onClick={() => setQ(x)}
                className="rounded-full bg-card px-3 py-1.5 font-bold ring-1 ring-line hover:ring-ink">{x}</button>
            ))}
          </>
        )}
      </div>

      {q.trim() && (
        <section className="mt-6" aria-live="polite">
          <h2 className="font-display text-2xl">Results</h2>
          {found.length > 0 && (
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {found.map((g) => (
                <li key={g.id}>
                  <Link href={`/g/${g.id}`} className="surface lift flex items-center gap-4 rounded-2xl p-3">
                    <GameCover game={g} compact className="w-24 shrink-0 !rounded-xl" />
                    <span className="min-w-0">
                      <span className="block font-display text-lg leading-tight">{g.shortTitle}</span>
                      <span className="block text-sm text-muted">{g.genre} · {g.platform}</span>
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
          {!found.length && !inside.length && (
            <div className="surface mt-4 grid justify-items-center gap-3 rounded-2xl p-6 text-center text-muted">
              <p>Nothing matches “{q.trim()}”. Try a game&apos;s name, or a name you saw in the game.</p>
              <Link href={`/start?name=${encodeURIComponent(q.trim())}`} className="flex w-fit items-center gap-1.5 rounded-full bg-card px-4 py-2 font-bold text-ink ring-1 ring-line hover:ring-ink">
                <Plus size={15} aria-hidden="true" /> Not here? Start {q.trim()}
              </Link>
            </div>
          )}
        </section>
      )}
    </>
  );
}
