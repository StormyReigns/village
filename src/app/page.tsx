import { Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { getGames } from '@/lib/games-data';
import { listed, type Game } from '@/data/games';
import { MarketDayButton } from '@/components/HowItWorks';
import { GameBrowser, type EntryHit } from '@/components/GameBrowser';
import { AccountButton } from '@/components/AccountButton';
import { LogoMark, Wordmark } from '@/components/Logo';
import { Piece } from '@/components/Piece';
import { withCovers } from '@/lib/pictures';
import { getApp } from '@/lib/app-data';
import { recentBuilds, recentVideos } from '@/lib/home-data';
import { foundingSpots, villageBuilderCredit } from '@/lib/credits-data';
import { BuiltByVillage } from '@/components/home/BuiltByVillage';
import { gemPeeksOf, peekOf, shown, showcaseOf, type Peek } from '@/lib/home';
import { shelfOf } from '@/lib/just-built';
import { sharePath } from '@/data/pages/links';
import { symbolFor } from '@/components/app/symbols';
import { AllGames } from '@/components/home/AllGames';
import { BlockShowcase, EveryKindOfGame, HelpBuild, JustBuiltSquare, SectionHead, WherePlayersAre } from '@/components/home/Square';
import { GameGem, StartGem } from '@/components/home/GameGem';

// The village square, Village's front page. Who lands here, and what each finds first:
//  - someone new, from a link or a friend: what Village is (the line on the banner), that their game is here
//    (the tiles, showing what's inside each app), and that real people build it (Just built, with names);
//  - a regular: "Back to <their game>" under the search, one tap;
//  - someone looking something up: the search, which reaches inside every game;
//  - a helper (the people answering questions on Reddit, making tier lists): how easy it is and how they're
//    credited (Help build it), and the creators and Discords Village works with (Where players are).
// Everything shown comes from the games' apps and the village's records: nothing is made up for the page.

export default async function VillageSquare() {
  // Every game, from the database (docs/games.md); cached, so the page still prerenders.
  const games = withCovers(listed(await getGames())).sort((a, b) => a.popularity - b.popularity);
  return (
    <>
      {/* The square's header is the banner itself: the logo and your account along the top, the line on
          the sky, and the players on their hill. The ink bar is for the other screens. */}
      <header className="relative isolate overflow-hidden">
        <Image src="/village/banner.jpg" alt="Players from many kinds of games sit together on a hill, looking out over a castle, a lake and a city"
          fill priority sizes="100vw" className="-z-10 object-cover object-[50%_80%]" />
        <div className="mx-auto flex h-[250px] w-full max-w-6xl flex-col px-4 pt-3 sm:h-[300px] sm:px-6 lg:h-[340px]">
          <div className="flex items-center gap-3">
            {/* The wordmark sits on a solid chip so it reads on the busy sky, centered on the logo. The logo is
                bigger than the chip and sits over its left end, spilling past its top and bottom edges. */}
            <Link href="/" aria-label="Village square" className="flex items-center">
              <LogoMark height={110} className="relative z-10 -ml-2 h-[80px] w-[88px] drop-shadow-[0_4px_6px_rgb(0_0_0/0.25)] sm:h-[110px] sm:w-[121px]" />
              <span className="-ml-7 rounded-2xl bg-card py-1.5 pl-8 pr-4 shadow-sm">
                <Wordmark slice={false} className="text-[30px] text-ink sm:text-[34px]" />
              </span>
            </Link>
            <div className="ml-auto flex items-center gap-1 rounded-full bg-ink/85 p-1">
              <MarketDayButton className="hidden text-signal sm:inline-flex" />
              <AccountButton quiet dark />
            </div>
          </div>
          {/* One line on the sky, above the players' heads: the hill is the picture's, so nothing else goes over it. */}
          <h1 className="mx-auto mt-2 max-w-2xl text-balance text-center font-display text-2xl leading-tight text-ink [text-shadow:0_0_18px_rgb(255_255_255/0.85),0_0_4px_rgb(255_255_255/0.6)] sm:mt-3 sm:text-4xl lg:text-[2.6rem]">
            Companion apps, built by the people who play
          </h1>
        </div>
      </header>

      <Suspense fallback={<Loading games={games} />}>
        <Square games={games} />
      </Suspense>

      <footer className="mt-16 border-t border-line bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Link href="/" aria-label="Village square" className="flex items-center gap-1">
            <LogoMark height={36} className="h-9 w-10" />
            <Wordmark slice={false} className="text-[22px] text-ink" />
          </Link>
          <p className="max-w-xl sm:text-right">
            Made by players, for players. What villagers write is shared under CC BY-SA, with sources cited.
            Unofficial fan project, not affiliated with Nintendo, Intelligent Systems, or any game publisher.
          </p>
        </div>
      </footer>
    </>
  );
}

/** While the apps load (rarely seen: they're cached): the search, and the split outline, the loading look. */
function Loading({ games }: { games: Game[] }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6">
      <GameBrowser games={games} />
      <div className="mt-16 grid place-items-center"><Piece size={64} outline /></div>
    </main>
  );
}

const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

async function Square({ games }: { games: Game[] }) {
  const apps = await Promise.all(games.map(async (game) => ({ game, pages: await getApp(game.id) })));
  const ids = games.map((g) => g.id);
  const [builds, videos, builders, spots] = await Promise.all([
    recentBuilds(ids), recentVideos(ids), villageBuilderCredit(ids), foundingSpots(ids),
  ]);

  // The search also looks inside every game's app. Spoilers stay out.
  const hits = apps.flatMap(({ game: g, pages }) => pages.flatMap((p) => p.blocks.flatMap((b) => b.entries.filter((e) => !e.spoiler).map((e): EntryHit => ({
    key: `${g.id}.${b.id}.${e.id}`, game: g.shortTitle, name: e.name,
    where: p.title === b.title ? p.title : `${p.title} · ${b.title}`,
    href: sharePath(g.id, p, b, e),
    text: [e.description, ...e.sections.map((x) => x.text), ...Object.values(e.categories)].join(' '),
  })))));

  // Every entry a visitor may see, as its piece: by its address (for Just built) and by its card (for videos).
  const byKey = new Map<string, { peek: Peek; game: string }>();
  const byCard = new Map<string, { peek: Peek; game: string }>();
  for (const { game, pages } of apps) for (const page of pages) for (const block of page.blocks) for (const e of shown(block)) {
    const at = { peek: peekOf(game, page, block, e, symbolFor), game: game.shortTitle };
    byKey.set(at.peek.key, at);
    if (e.ref?.card) byCard.set(e.ref.card, at);
  }

  // Published Drafts from every game on one shelf: their Blocks are told apart by game.
  const drops = shelfOf(builds.map((r) => ({ ...r, block_key: `${r.game_id}.${r.block_key}` })), (b, e) => byKey.has(`${b}.${e}`), dayOf, 14);
  const newest = drops[0]?.items[0];
  const credit = newest && byKey.get(newest.key) ? { ...byKey.get(newest.key)!, by: newest.by } : undefined;

  const top = games.slice(0, 5);
  return (
    <>
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <GameBrowser games={games} entries={hits} />

        <section className="mt-10" aria-labelledby="games">
          <SectionHead id="games" title="Pick your game"
            action={<p className="text-sm text-muted">{games.length} {games.length === 1 ? 'game' : 'games'} so far, more on the way</p>}>
            Each game gets its own app, made and checked by the players who know it best. Look anything up, or add what you know.
          </SectionHead>
          <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 sm:gap-x-8 lg:grid-cols-4 lg:gap-x-10">
            {top.map((g) => {
              const pages = apps.find((a) => a.game.id === g.id)?.pages ?? [];
              // A pool of its entries with pictures, for the gem to show at random.
              return <li key={g.id}><GameGem game={g} peeks={gemPeeksOf(g, pages, symbolFor)} /></li>;
            })}
            <li><StartGem /></li>
          </ul>
        </section>
        {games.length >= 6 && <AllGames games={games} />}

        <JustBuiltSquare drops={drops} peeks={byKey} />
        {/* Who built it: this week's top builders and the Founding spots left, small (docs/rewards.md). */}
        <BuiltByVillage byGame={builders} spots={spots} />
        <BlockShowcase cards={showcaseOf(apps, symbolFor)} />
      </main>

      <HelpBuild games={games} credit={credit} spots={spots} />

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <WherePlayersAre videos={videos} entries={byCard} />
        <EveryKindOfGame games={games} />
      </div>
    </>
  );
}
