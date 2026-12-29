import { getApp } from '@/lib/app-data';
import { findGame } from '@/lib/games-data';
import { keepsPins, shelvesOf } from '@/lib/my-map';

// What a player's own pin can be (docs/blocks/world.md, "My map" and "Your pins"): a game's Blocks and entries with only their names and symbols. Read
// from the app's own cached Pages, the same for everyone, so it never asks the database. The browser asks once, on the Page with the map.
export async function GET(_req: Request, ctx: RouteContext<'/api/map-things/[game]'>) {
  const { game } = await ctx.params;
  const found = await findGame(game), pages = found ? await getApp(game) : [];
  if (!keepsPins(found, pages)) return Response.json({ shelves: [] }, { status: 404 });
  return Response.json({ shelves: shelvesOf(pages) }, { headers: { 'cache-control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=600' } });
}
