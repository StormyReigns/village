import { Suspense } from 'react';
import type { Metadata } from 'next';
import { listed, type Game } from '@/data/games';
import { symbolFor } from '@/components/app/symbols';
import { GameBrowser } from '@/components/GameBrowser';
import { MostWanted } from '@/components/home/Asks';
import { BannerSearch, bannerCards } from '@/components/home/BannerParts';
import { HomeAccount } from '@/components/home/HomeAccount';
import { HomeBar } from '@/components/home/HomeBar';
import { HomeEarly } from '@/components/home/HomeEarly';
import { HomeFeed, type Build } from '@/components/home/HomeFeed';
import { HomeFooter } from '@/components/home/HomeFooter';
import { HomeStrip, WhatIsVillage } from '@/components/home/HomeStrip';
import { HomeTiles } from '@/components/home/HomeTiles';
import { getApp } from '@/lib/app-data';
import { getGames } from '@/lib/games-data';
import { entryCount, gemPeeksOf } from '@/lib/home';
import { builtOf, entriesFound } from '@/lib/home-built';
import { recentBuilds, waitingCounts } from '@/lib/home-data';
import { HOME_DEFAULT, homeHref } from '@/lib/home-switch';
import { withCovers } from '@/lib/pictures';

// The new front page (Build 37, docs/home.md, "The new home"), served at "/" by src/lib/home-switch.ts: a plain header,
// find your game, and what's happening right now. For now behind /?home=new.

export const metadata: Metadata = { alternates: { canonical: '/' }, ...(HOME_DEFAULT === 'new' ? {} : { robots: { index: false } }) };

export default async function NewHome() {
  const games = withCovers(listed(await getGames())).sort((a, b) => a.popularity - b.popularity);
  return (
    <>
      <HomeEarly />
      <HomeBar />
      <Suspense fallback={null}><Strip games={games} /></Suspense>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 sm:px-6">
        <h1 className="sr-only">Village: game companion apps, built by the players</h1>
        <div className="pt-4 sm:pt-8">
          <Suspense fallback={<GameBrowser home games={games} />}><BannerSearch home games={games} /></Suspense>
        </div>
        <Suspense fallback={null}><Now games={games} /></Suspense>
        <MostWanted small />
      </main>
      <HomeFooter home={homeHref('new')}>
        <Suspense fallback={null}><About games={games} /></Suspense>
        <HomeAccount />
      </HomeFooter>
    </>
  );
}

const Strip = async ({ games }: { games: Game[] }) => <HomeStrip {...await bannerCards(games)} />;
const About = async ({ games }: { games: Game[] }) => <WhatIsVillage {...await bannerCards(games)} />;

/** Fresh builds handed to the feed, which picks from them: enough that your games have theirs. */
const BUILDS = 40;

async function Now({ games }: { games: Game[] }) {
  const ids = games.map((g) => g.id);
  const [apps, builds, waiting] = await Promise.all([
    Promise.all(games.map(async (game) => ({ game, pages: await getApp(game.id) }))), recentBuilds(ids), waitingCounts(ids),
  ]);
  const { byKey } = entriesFound(apps);
  const { drops, lines } = builtOf(apps, builds, byKey, BUILDS);
  const fresh = drops.flatMap((d) => d.items).map((it): Build => {
    const { peek, game, gameId, page } = byKey.get(it.key)!, line = lines.get(it.draft);
    const { image, symbol, initials, color } = peek;
    return {
      id: it.draft, game: gameId, at: it.at, href: peek.href, look: { image: line?.image ?? image, symbol, initials, color },
      words: line ? `${peek.name}: ${line.text}` : `${peek.name} ${it.fresh ? 'is new in the app' : 'was updated'}`,
      path: `${game} › ${page}`, by: it.by.name,
    };
  });
  return (
    <>
      <HomeTiles tiles={apps.map(({ game, pages }) => ({ game, peeks: gemPeeksOf(game, pages, symbolFor), live: { entries: entryCount(pages), waiting: waiting[game.id] ?? 0 } }))} />
      <HomeFeed builds={fresh} />
    </>
  );
}
