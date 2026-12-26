import { getApp } from '@/lib/app-data';
import { leanPages } from '@/lib/app-search';
import { findGame } from '@/lib/games-data';

// What the Home button's search looks through (docs/home-button.md, "Search"): a game's entries with only their names,
// words and pictures. Read from the app's own cached Pages, the same for everyone, so it never asks the database. The
// browser asks for it once, as the search is first pulled up.
export async function GET(_req: Request, ctx: RouteContext<'/api/find/[game]'>) {
  const { game } = await ctx.params;
  if (!await findGame(game)) return Response.json({ pages: [] }, { status: 404 });
  return Response.json({ pages: leanPages(await getApp(game)) }, { headers: { 'cache-control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=600' } });
}
