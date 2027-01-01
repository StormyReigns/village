import type { NextRequest } from 'next/server';
import { getApp } from '@/lib/app-data';
import { findGame } from '@/lib/games-data';
import { isThere } from '@/lib/there';

// Whether an address under /g/ leads anywhere, for the proxy (src/proxy.ts), which can't read the site's own kept copies. Nothing new is
// asked of the database, and nothing is saved: the same copies the pages are drawn from.
export async function GET(req: NextRequest, ctx: RouteContext<'/api/there/[game]'>) {
  const { game: id } = await ctx.params, q = req.nextUrl.searchParams;
  const answer = (there: boolean) => Response.json({ there }, { headers: { 'cache-control': 'public, max-age=0, s-maxage=60' } });
  // A list that can't be read throws, so this answers with an error, and the proxy lets the page through: nothing is called missing then.
  const game = await findGame(id);
  if (!game) return answer(false);
  const page = q.get('page') ?? undefined;
  return answer(!page || isThere(await getApp(id), game.movedPages, page, q.get('item') ?? undefined));
}
