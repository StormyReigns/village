import { entryLinks } from '@/data/pages/links';
import { getApp } from '@/lib/app-data';
import { findGame } from '@/lib/games-data';

// Every entry's name and address, so a Page can link the names in its words (src/components/app/entry-names.ts). Sent with each Page, one
// renamed entry wrote every Page of the game again (Build 84). From the app's own kept copy, the same for everyone.
export async function GET(_req: Request, ctx: RouteContext<'/api/names/[game]'>) {
  const { game } = await ctx.params;
  if (!await findGame(game)) return Response.json([], { status: 404, headers: { 'cache-control': 'no-store' } });
  return Response.json(entryLinks(game, await getApp(game)), { headers: { 'cache-control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=600' } });
}
