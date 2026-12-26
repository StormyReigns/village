import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { Award, ChevronRight, Hammer } from 'lucide-react';
import { AccountButton } from '@/components/AccountButton';
import { Avatar } from '@/components/Avatar';
import { TopBar } from '@/components/Logo';
import { getGames } from '@/lib/games-data';
import { listed } from '@/data/games';
import { foundingSpots, villageBuilderCredit } from '@/lib/credits-data';
import { addUp, builtWords, foundingLeft, weekTop, weekWords } from '@/lib/live-credit';

// The village-wide Builders page (docs/rewards.md, "Home row"), opened from "Built by the village" on the front page:
// this week's top builders across games, then each game's builders in short, opening that game's Builders page.

export const metadata: Metadata = {
  title: 'Builders',
  description: 'The players who build Village’s game apps, and what of theirs is live.',
};

const shell = 'mx-auto w-full max-w-3xl px-4 pb-16 pt-6 sm:px-6';

export default function VillageBuilders() {
  return (
    <>
      <TopBar at={{ here: 'Builders' }} actions={<AccountButton quiet dark />} />
      <main className={shell}>
        <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-2xl bg-card" />}>
          <Builders />
        </Suspense>
      </main>
    </>
  );
}

async function Builders() {
  const games = listed(await getGames());
  const ids = games.map((g) => g.id);
  const [byGame, spots] = await Promise.all([villageBuilderCredit(ids), foundingSpots(ids)]);
  const top = weekTop(games.map((g) => byGame[g.id] ?? []), 12);
  const left = foundingLeft(spots);
  const gameName = new Map(games.map((g) => [g.id, g.shortTitle]));

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="font-display text-3xl leading-tight sm:text-4xl">Builders</h1>
        <p className="mt-1.5 text-muted">Every game app on Village is built by players. Here&apos;s who, and what of theirs is in the apps now.</p>
        {left && <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-sun"><Award size={15} aria-hidden="true" /> {left}</p>}
      </header>

      {top.length > 0 && (
        <section className="surface rounded-2xl p-5" aria-labelledby="this-week">
          <h2 id="this-week" className="font-display text-xl">This week</h2>
          <p className="text-sm text-muted">What went live in the last 7 days.</p>
          <ul className="mt-3 grid gap-1 sm:grid-cols-2">
            {top.map((b) => {
              const where = games.filter((g) => byGame[g.id]?.some((x) => x.id === b.id && x.week > 0)).map((g) => gameName.get(g.id));
              const inner = (
                <>
                  <Avatar name={b.name} url={b.avatar} size={36} />
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{b.name}</span>
                    <span className="block truncate text-xs text-muted">{weekWords(b.week)} · {where.join(', ')}</span>
                  </span>
                </>
              );
              return (
                <li key={b.id}>
                  {b.username
                    ? <Link href={`/u/${b.username}`} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-card-2">{inner}</Link>
                    : <span className="flex items-center gap-3 px-2 py-1.5">{inner}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="by-game" className="grid gap-3">
        <h2 id="by-game" className="font-display text-2xl">By game</h2>
        <ul className="grid gap-3">
          {games.map((g) => {
            const list = byGame[g.id] ?? [];
            const built = builtWords(addUp(list));
            return (
              <li key={g.id}>
                <Link href={`/g/${g.id}/credits`} className="surface lift flex items-center gap-4 rounded-2xl border-l-4 p-4" style={{ borderLeftColor: `var(--${g.hue})` }}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{g.shortTitle}</span>
                    <span className="block text-sm text-muted">
                      {list.length ? `${list.length} ${list.length === 1 ? 'builder' : 'builders'}${built ? ` · ${built}` : ''}` : 'No builders yet: be the first'}
                    </span>
                    {list.length > 0 && <span className="mt-0.5 block truncate text-xs text-muted">{list.slice(0, 3).map((b) => b.name).join(', ')}{list.length > 3 ? ` and ${list.length - 3} more` : ''}</span>}
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <Link href="/" className="btn-primary inline-flex w-fit items-center gap-2 rounded-full px-4 py-2 text-sm font-bold">
        <Hammer size={15} aria-hidden="true" /> Pick a game to help build
      </Link>
    </div>
  );
}
