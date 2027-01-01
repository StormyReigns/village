import { getApp } from '@/lib/app-data';
import { ASKED, ASKED_S, askedOf } from '@/lib/asked';
import { findGame } from '@/lib/games-data';
import { supabaseConfigured } from '@/lib/supabase/config';
import { reader } from '@/lib/supabase/reader';

// What signed-out readers would each ask the database, asked once a minute for all of them (src/lib/asked.ts, docs/database-use.md, "Signed
// out"). Read as a visitor, so it holds only what any visitor is given. Kept by Vercel's edge, not in the shared cache ('use cache: remote'):
// there, one kept is handed out without running this at all (docs/database-use.md says why, with the costs).

/** Nothing to hand out: the browser asks the database itself. Not an error to anyone. */
const askYourself = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

export async function GET(req: Request, ctx: RouteContext<'/api/asked/[what]'>) {
  const asks = askedOf((await ctx.params).what, new URL(req.url).search);
  if (!supabaseConfigured || !asks) return askYourself();
  const { what, about, about: { game, blocks } } = asks;
  try {
    // Only about what's there, and Blocks of one Page, as a page asks: a made-up address never reaches the database.
    if (game && !await findGame(game)) return askYourself();
    if (blocks.length && !(await getApp(game)).some((p) => blocks.every((b) => p.blocks.some((x) => x.id === b)))) return askYourself();
    return Response.json(await ASKED[what](reader(), about), { headers: { 'cache-control': `public, max-age=0, s-maxage=${ASKED_S}` } });
  } catch (e) {
    console.warn(`What visitors ask couldn't be read (${what}):`, e);
    return askYourself();
  }
}
