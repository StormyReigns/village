import { getApp } from '@/lib/app-data';
import { findGame } from '@/lib/games-data';
import { entriesIn } from '@/lib/whole-game';
import { entriesVersion } from '@/lib/whole-game-server';

// A game's entries, for the pages that come without them (src/lib/whole-game.ts). Everyone gets the same, from the app's own kept copy,
// so the database isn't asked. Under its own version an answer never changes, so the browser and Vercel's edge keep it; asked for by
// another (a page a little older or newer than this copy), it's what's here now, kept nowhere.
export async function GET(req: Request, ctx: RouteContext<'/api/entries/[game]'>) {
  const { game } = await ctx.params, asked = new URL(req.url).searchParams.get('v');
  if (!await findGame(game)) return Response.json({}, { status: 404, headers: { 'cache-control': 'no-store' } });
  const pages = await getApp(game);
  return Response.json(entriesIn(pages), { headers: { 'cache-control': asked === entriesVersion(pages) ? 'public, max-age=31536000, s-maxage=31536000, immutable' : 'no-store' } });
}
