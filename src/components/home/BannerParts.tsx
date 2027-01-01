import type { Game } from '@/data/games';
import { symbolFor } from '@/components/app/symbols';
import { sharePath } from '@/data/pages/links';
import { getApp } from '@/lib/app-data';
import { bannerRows } from '@/lib/banner-data';
import { cardOf, type BannerRow } from '@/lib/banner';

const appsOf = (games: Game[]) => Promise.all(games.map(async (game) => ({ game, pages: await getApp(game.id) })));

/** The build animation's cards (docs/home.md): entries published in the last burst, and the hand-picked set (src/lib/banner.ts). */
export async function bannerCards(games: Game[]) {
  const [apps, rows] = await Promise.all([appsOf(games), bannerRows(games.map((g) => g.id))]);
  const build = (list: BannerRow[]) => list.flatMap((r) => {
    const app = apps.find((a) => a.game.id === r.gameId);
    const card = app && cardOf(r, app.game, app.pages, { symbolOf: symbolFor, hrefOf: (p, b, e) => sharePath(app.game.id, p, b, e) });
    return card ? [card] : [];
  });
  return { live: build(rows.live), fallback: build(rows.fallback) };
}
