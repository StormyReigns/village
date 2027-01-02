import { cache, Suspense } from 'react';
import type { Metadata } from 'next';
import { listed, type Game } from '@/data/games';
import { symbolFor } from '@/components/app/symbols';
import { bannerCards } from '@/components/home/BannerParts';
import { HomeBar } from '@/components/home/HomeBar';
import { HomeEarly } from '@/components/home/HomeEarly';
import { HomeFeed, type Built } from '@/components/home/HomeFeed';
import { GemsRoom, HomeFind } from '@/components/home/HomeFind';
import { HomeLinks } from '@/components/home/HomeLinks';
import { HomeStrip, WhatIsVillage } from '@/components/home/HomeStrip';
import { GamesColumn, HomeTiles } from '@/components/home/HomeTiles';
import { getApp } from '@/lib/app-data';
import { getGames } from '@/lib/games-data';
import { entryCount, gemPeeksOf } from '@/lib/home';
import { builtOf, entriesFound } from '@/lib/home-built';
import { pinnedPosts, recentBuilds, waitingCounts } from '@/lib/home-data';
import { makersOf } from '@/lib/made-by';
import { withCovers } from '@/lib/pictures';

// The front page (Build 37, docs/home.md, "The new home"): a plain header, find your game, and what's happening right now.

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default async function Home() {
  const games = withCovers(listed(await getGames())).sort((a, b) => a.popularity - b.popularity);
  return (
    <>
      <HomeEarly />
      <HomeBar />
      <main className="w-full flex-1">
        <h1 className="sr-only">Village: game companion apps, built by the players</h1>
        <HomeFind games={games} gems={<Suspense fallback={<GemsRoom count={games.length} />}><Gems games={games} /></Suspense>} />
        {/* Under the stage, so the header and the stage are one, and the games stay put when it folds away. */}
        <Suspense fallback={null}><Strip games={games} /></Suspense>
        <div className="home-wide mx-auto w-full max-w-3xl px-4 pb-10 sm:px-6">
          <Suspense fallback={null}><Column games={games} /></Suspense>
          <Suspense fallback={null}><Now games={games} /></Suspense>
        </div>
      </main>
    </>
  );
}

const Strip = async ({ games }: { games: Game[] }) => <HomeStrip {...await bannerCards(games)} />;
const Links = ({ games }: { games: Game[] }) => <HomeLinks makers={makersOf(games)}><Suspense fallback={null}><About games={games} /></Suspense></HomeLinks>;
const About = async ({ games }: { games: Game[] }) => <WhatIsVillage {...await bannerCards(games)} />;

/** Every game's app, read once for the gems and the feed. */
const readApps = cache((games: Game[]) => Promise.all(games.map(async (game) => ({ game, pages: await getApp(game.id) }))));

const readTiles = cache(async (games: Game[]) => {
  const [apps, waiting] = await Promise.all([readApps(games), waitingCounts(games.map((g) => g.id))]);
  return apps.map(({ game, pages }) => ({ game, peeks: gemPeeksOf(game, pages, symbolFor), live: { entries: entryCount(pages), waiting: waiting[game.id] ?? 0 } }));
});
const Gems = async ({ games }: { games: Game[] }) => <HomeTiles tiles={await readTiles(games)} />;
const Column = async ({ games }: { games: Game[] }) => <GamesColumn tiles={(await readTiles(games)).map((t) => ({ ...t, peeks: t.peeks.slice(0, 1) }))} links={<Links games={games} />} />;

async function Now({ games }: { games: Game[] }) {
  const [apps, builds, pins] = await Promise.all([readApps(games), recentBuilds(games.map((g) => g.id)), pinnedPosts()]);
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
  return <HomeFeed builds={fresh} pins={pins} links={<Links games={games} />} />;
}
