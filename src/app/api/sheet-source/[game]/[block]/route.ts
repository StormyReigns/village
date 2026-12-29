import { getApp } from '@/lib/app-data';
import { findSource } from '@/lib/player-sheets';
import { symbolFor } from '@/components/app/symbols';

// What a sheet's columns are filled from (docs/blocks/planner.md, "Sheets"): one Block's entries as they are in the app now, light: names,
// pictures and short values. Read from the app's own cached Pages, the same for everyone, so it never asks the database. Never kept by
// a browser, and half a minute at most on the way, so a published fix shows in every sheet.
export async function GET(_req: Request, ctx: RouteContext<'/api/sheet-source/[game]/[block]'>) {
  const { game, block } = await ctx.params;
  const src = findSource(await getApp(game), block, symbolFor);
  if (!src) return Response.json({ error: 'Not in this app' }, { status: 404 });
  return Response.json(src, { headers: { 'cache-control': 'public, max-age=0, s-maxage=30, must-revalidate' } });
}
