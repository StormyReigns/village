'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import type { Game } from '@/data/games';
import { GamePicture } from './GamePicture';
import { useViewSetting } from '@/components/useViewSetting';
import { ResetChip } from '@/components/ViewSelect';

type Order = 'az' | 'genre';

/** Every game, A to Z or by genre: earns its place on the front page once there are enough games to look through. */
export function AllGames({ games }: { games: Game[] }) {
  const [order, setOrder, orderMeta] = useViewSetting<Order>('home:all-games:order', 'az');
  const groups = useMemo(() => {
    const sorted = [...games].sort((a, b) => a.shortTitle.localeCompare(b.shortTitle));
    const key = (g: Game) => (order === 'az' ? g.shortTitle[0].toUpperCase() : g.genre);
    const map = new Map<string, Game[]>();
    for (const g of sorted) map.set(key(g), [...(map.get(key(g)) ?? []), g]);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [games, order]);

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl">All games</h2>
        <div role="group" aria-label="Sort games" className="surface flex rounded-full p-1 text-sm font-bold">
          {(['az', 'genre'] as Order[]).map((o) => (
            <button key={o} onClick={() => setOrder(o)} aria-pressed={order === o}
              className={'rounded-full px-3 py-1.5 ' + (order === o ? 'bg-ink text-white' : 'text-muted hover:text-ink')}>
              {o === 'az' ? 'A–Z' : 'Genre'}
            </button>
          ))}
        </div>
        {!orderMeta.isDefault && <ResetChip label="Sorted by genre" onReset={orderMeta.reset} className="sm:ml-auto" />}
      </div>
      <div className="mt-4 grid gap-5">
        {groups.map(([label, list]) => (
          <div key={label}>
            <h3 className="text-sm font-bold uppercase tracking-wide text-muted">{label}</h3>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {list.map((g) => (
                <li key={g.id}>
                  <Link href={`/g/${g.id}`} className="surface lift flex items-center gap-4 rounded-2xl p-3">
                    <GamePicture game={g} size="sm" className="aspect-[16/9] w-32 shrink-0 rounded-xl" />
                    <span className="min-w-0">
                      <span className="block font-display text-lg leading-tight">{g.title}</span>
                      <span className="block text-sm text-muted">{g.genre} · {g.platform}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
