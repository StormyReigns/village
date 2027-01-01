import type { NextRequest } from 'next/server';
import { STARTER_GAMES } from '@/data/games';
import { getApp } from '@/lib/app-data';
import { getGames } from '@/lib/games-data';
import { isThere } from '@/lib/there';

// Whether an address under /g/ leads anywhere, for the proxy (src/proxy.ts), which can't read the site's own kept copies. Nothing new is
// asked of the database, and nothing is saved: the same copies the pages are drawn from.
export async function GET(req: NextRequest, ctx: RouteContext<'/api/there/[game]'>) {
  const { game: id } = await ctx.params, q = req.nextUrl.searchParams;
  const answer = (there: boolean) => Response.json({ there }, { headers: { 'cache-control': 'public, max-age=0, s-maxage=60' } });
  const games = await getGames(), game = games.find((g) => g.id === id);
  // The list in the code stands in when the database can't be read: a game that isn't on it may well be there.
  if (!game) return answer(JSON.stringify(games) === JSON.stringify(STARTER_GAMES));
  const page = q.get('page') ?? undefined;
  return answer(!page || isThere(await getApp(id), game.movedPages, page, q.get('item') ?? undefined));
}
