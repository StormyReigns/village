import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getGames } from '@/lib/games-data';
import { listed, type Game } from '@/data/games';
import { Piece } from '@/components/Piece';
import { withCovers } from '@/lib/pictures';
import { getApp } from '@/lib/app-data';
import { recentBuilds, recentVideos, waitingCounts } from '@/lib/home-data';
import { HOME_DEFAULT } from '@/lib/home-switch';
import { foundingSpots, villageBuilderCredit } from '@/lib/credits-data';
import { BuiltByVillage } from '@/components/home/BuiltByVillage';
import { entryCount, gemPeeksOf } from '@/lib/home';
import { builtOf, entriesFound } from '@/lib/home-built';
import { symbolFor } from '@/components/app/symbols';
import { AllGames } from '@/components/home/AllGames';
import { HomeFooter } from '@/components/home/HomeFooter';
import { HelpBuild, JustBuiltSquare, WherePlayersAre } from '@/components/home/Square';
import { MostWanted } from '@/components/home/Asks';
import { GameGem, StartGem } from '@/components/home/GameGem';
import { LiveBanner } from '@/components/home/BannerParts';

// The village square, Village's front page (the old one: the new one is home/new/page.tsx, and src/lib/home-switch.ts says
// which shows at "/"). Who lands here, and what each finds first:
//  - someone new, from a link or a friend: what Village is (the line on the banner), that their game is here
//    (the tiles, showing what's inside each app), and that real people build it (Just built, with names);
//  - a regular: "Back to <their game>" under the search, one tap;
//  - someone looking something up: the search, which reaches inside every game;
//  - a helper (the people answering questions on Reddit, making tier lists): how easy it is and how they're
//    credited (Help build it), and the creators and Discords Village works with (Where players are).
// Everything shown comes from the games' apps and the village's records: nothing is made up for the page.

/** Search engines are given only the standard home. */
export const metadata: Metadata = HOME_DEFAULT === 'old' ? {} : { alternates: { canonical: '/' }, robots: { index: false } };

export default async function VillageSquare() {
  // Every game, from the database (docs/games.md); cached, so the page still prerenders.
  const games = withCovers(listed(await getGames())).sort((a, b) => a.popularity - b.popularity);
  return (
    <>
      {/* The square's header is the banner (Build 19, docs/home.md): find your game on the left, and on the right a
          real ghost crossing into the app. It shows at once; its search reaches inside the games, and its cards
          arrive, a moment later. */}
      <LiveBanner games={games} />

      <Suspense fallback={<Loading />}>
        <Square games={games} />
      </Suspense>

      <HomeFooter games={games} />
    </>
  );
}

/** While the apps load (rarely seen: they're cached): the split outline, the loading look. The search is in the banner. */
function Loading() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6">
      <div className="mt-16 grid place-items-center"><Piece size={64} outline /></div>
    </main>
  );
}

async function Square({ games }: { games: Game[] }) {
  const apps = await Promise.all(games.map(async (game) => ({ game, pages: await getApp(game.id) })));
  const ids = games.map((g) => g.id);
  const [builds, videos, builders, spots, waiting] = await Promise.all([
    recentBuilds(ids), recentVideos(ids), villageBuilderCredit(ids), foundingSpots(ids), waitingCounts(ids),
  ]);

  const { byKey, byCard } = entriesFound(apps);
  const { drops, lines } = builtOf(apps, builds, byKey, 14);
  const newest = drops[0]?.items[0];
  const credit = newest && byKey.get(newest.key) ? { ...byKey.get(newest.key)!, by: newest.by } : undefined;

  // Four games and "Your game next?": one row on a computer (Build 20). More games are under All games.
  const top = games.slice(0, 4);
  return (
    <>
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        {/* Straight after the search: no heading or count in between (Build 20, Matt: that space was wasted). */}
        <section className="mt-8 sm:mt-10" aria-labelledby="games">
          <h2 id="games" className="sr-only">Games</h2>
          <ul data-gems className="grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 sm:gap-x-8 lg:grid-cols-5 lg:gap-x-6">
            {top.map((g) => {
              const pages = apps.find((a) => a.game.id === g.id)?.pages ?? [];
              // A pool of its entries with pictures, for the gem to show at random; and what's live in it now.
              return <li key={g.id}><GameGem game={g} peeks={gemPeeksOf(g, pages, symbolFor)} live={{ entries: entryCount(pages), waiting: waiting[g.id] ?? 0 }} /></li>;
            })}
            <li><StartGem /></li>
          </ul>
        </section>
        {games.length > top.length && <AllGames games={games} />}

        <MostWanted />
        <JustBuiltSquare drops={drops} peeks={byKey} lines={lines} />
        {/* Who built it: this week's top builders and the Founding spots left, small (docs/rewards.md). */}
        <BuiltByVillage byGame={builders} spots={spots} />
      </main>

      <HelpBuild games={games} credit={credit} spots={spots} />

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <WherePlayersAre videos={videos} entries={byCard} />
      </div>
    </>
  );
}
