import { getApp } from '@/lib/app-data';
import { findGame } from '@/lib/games-data';
import { shelvesOf } from '@/lib/my-map';

// What a pin on My map can be (docs/blocks/world.md, "My map"): a game's Blocks and entries with only their names and symbols. Read
// from the app's own cached Pages, the same for everyone, so it never asks the database. The browser asks once, on the Page with the map.
export async function GET(_req: Request, ctx: RouteContext<'/api/map-things/[game]'>) {
  const { game } = await ctx.params;
  if (!(await findGame(game))?.myMap) return Response.json({ shelves: [] }, { status: 404 });
  return Response.json({ shelves: shelvesOf(await getApp(game)) }, { headers: { 'cache-control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=600' } });
}
