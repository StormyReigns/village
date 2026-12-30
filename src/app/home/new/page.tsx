import { Suspense } from 'react';
import type { Metadata } from 'next';
import { listed, type Game } from '@/data/games';
import { symbolFor } from '@/components/app/symbols';
import { GameBrowser } from '@/components/GameBrowser';
import { MostWanted } from '@/components/home/Asks';
import { bannerCards } from '@/components/home/BannerParts';
import { HomeBar } from '@/components/home/HomeBar';
import { HomeEarly } from '@/components/home/HomeEarly';
import { HomeFeed, type Built } from '@/components/home/HomeFeed';
import { HomeFooter } from '@/components/home/HomeFooter';
import { HomeStrip, WhatIsVillage } from '@/components/home/HomeStrip';
import { HomeTiles } from '@/components/home/HomeTiles';
import { WhatLine } from '@/components/home/WhatLine';
import { getApp } from '@/lib/app-data';
import { getGames } from '@/lib/games-data';
import { entryCount, gemPeeksOf } from '@/lib/home';
import { builtOf, entriesFound } from '@/lib/home-built';
import { pinnedPosts, recentBuilds, waitingCounts } from '@/lib/home-data';
import { HOME_DEFAULT, homeHref } from '@/lib/home-switch';
import { withCovers } from '@/lib/pictures';

// The new front page (Build 37, docs/home.md, "The new home"), served at "/" by src/lib/home-switch.ts: a plain header,
// find your game, and what's happening right now. The standard one since 2026-12-24.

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
          <WhatLine />
          <GameBrowser home games={games} />
        </div>
        <Suspense fallback={null}><Now games={games} /></Suspense>
        <MostWanted small />
      </main>
      <HomeFooter home={homeHref('new')}>
        <Suspense fallback={null}><About games={games} /></Suspense>
      </HomeFooter>
    </>
  );
}

const Strip = async ({ games }: { games: Game[] }) => <HomeStrip {...await bannerCards(games)} />;
const About = async ({ games }: { games: Game[] }) => <WhatIsVillage {...await bannerCards(games)} />;

async function Now({ games }: { games: Game[] }) {
  const ids = games.map((g) => g.id);
  const [apps, builds, waiting, pins] = await Promise.all([
    Promise.all(games.map(async (game) => ({ game, pages: await getApp(game.id) }))), recentBuilds(ids), waitingCounts(ids), pinnedPosts(),
  ]);
  const { byKey, byCard } = entriesFound(apps);
  // All that was read (a few from each game): the feed picks, and cutting by date here would lose a quieter game.
  const { drops, lines } = builtOf(apps, builds, byKey, Infinity);
  const cardOf = new Map([...byCard].map(([card, found]) => [found.peek.key, card]));
  const fresh = drops.flatMap((d) => d.items).map((it): Built => {
    const { peek, game, gameId, page } = byKey.get(it.key)!, line = lines.get(it.draft);
    const { image, symbol, initials, color } = peek;
    return {
      id: it.draft, card: cardOf.get(peek.key) ?? null, game: gameId, page, at: it.at, href: peek.href, name: peek.name,
      words: line?.text ?? (it.fresh ? 'New in the app' : 'Updated'), path: `${game} › ${page}`,
      look: { image: line?.image ?? image, symbol, initials, color },
    };
  });
  return (
    <>
      <HomeTiles tiles={apps.map(({ game, pages }) => ({ game, peeks: gemPeeksOf(game, pages, symbolFor), live: { entries: entryCount(pages), waiting: waiting[game.id] ?? 0 } }))} />
      <HomeFeed builds={fresh} pins={pins} />
    </>
  );
}
