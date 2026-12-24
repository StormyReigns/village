import { Suspense } from 'react';
import type { Game } from '@/data/games';
import { GameBrowser, type EntryHit } from '@/components/GameBrowser';
import { symbolFor } from '@/components/app/symbols';
import { sharePath } from '@/data/pages/links';
import { getApp } from '@/lib/app-data';
import { bannerRows } from '@/lib/banner-data';
import { BANNER_MAX, cardOf, type BannerRow } from '@/lib/banner';
import { peeksOf, shown } from '@/lib/home';
import { shadeHex } from '@/lib/shades';
import { HomeBanner } from './Banner';
import { BannerStage } from './BannerStage';
import { BannerVideo } from './BannerVideo';

// The front page's banner with its live parts (Build 19, docs/home.md). The banner shows at once; the search's
// reach inside the games, the cards and the video's still arrive a moment later, each in its own Suspense.

/** The banner, live. Also drawn in each skin on /lab/banner. */
export function LiveBanner({ games }: { games: Game[] }) {
  return (
    <HomeBanner
      search={<Suspense fallback={<GameBrowser banner games={games} />}><BannerSearch games={games} /></Suspense>}
      stage={<Suspense fallback={<BannerStage live={[]} fallback={[]} pending />}><BannerCards games={games} /></Suspense>}
      video={<Suspense fallback={<BannerVideo still={[]} />}><HighlightsCard games={games} /></Suspense>}
    />
  );
}

const appsOf = (games: Game[]) => Promise.all(games.map(async (game) => ({ game, pages: await getApp(game.id) })));

/** "Find your game": the search, which also looks inside every game's app. Spoilers stay out. `home`: the new home's. */
export async function BannerSearch({ games, home = false }: { games: Game[]; home?: boolean }) {
  const apps = await appsOf(games);
  const hits = apps.flatMap(({ game: g, pages }) => pages.flatMap((p) => p.blocks.flatMap((b) => b.entries.filter((e) => !e.spoiler).map((e): EntryHit => ({
    key: `${g.id}.${b.id}.${e.id}`, game: g.shortTitle, name: e.name,
    where: p.title === b.title ? p.title : `${p.title} · ${b.title}`,
    href: sharePath(g.id, p, b, e),
    text: [e.description, ...e.sections.map((x) => x.text), ...Object.values(e.categories)].join(' '),
  })))));
  return <GameBrowser banner home={home} games={games} entries={hits} />;
}

/** The banner's cards: entries published in the last burst, and the hand-picked set (src/lib/banner.ts). */
export async function bannerCards(games: Game[]) {
  const [apps, rows] = await Promise.all([appsOf(games), bannerRows(games.map((g) => g.id))]);
  const build = (list: BannerRow[]) => list.flatMap((r) => {
    const app = apps.find((a) => a.game.id === r.gameId);
    const card = app && cardOf(r, app.game, app.pages, { symbolOf: symbolFor, hrefOf: (p, b, e) => sharePath(app.game.id, p, b, e) });
    return card ? [card] : [];
  });
  return { live: build(rows.live), fallback: build(rows.fallback) };
}
async function BannerCards({ games }: { games: Game[] }) {
  return <BannerStage {...await bannerCards(games)} max={BANNER_MAX} />;
}

/** The video card: a still of real pieces from the most popular game's app until the highlights video exists. */
async function HighlightsCard({ games }: { games: Game[] }) {
  const game = games[0];
  if (!game) return <BannerVideo still={[]} />;
  const pages = await getApp(game.id);
  const still = peeksOf(game, pages, symbolFor, 4);
  const page = pages.find((p) => p.blocks.some((b) => shown(b).length));
  return <BannerVideo still={still} color={page ? shadeHex(page.tint, game.shade) : undefined} />;
}
