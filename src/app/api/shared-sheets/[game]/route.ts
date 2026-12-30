import { readSharedSheets } from '@/lib/shared-sheets';

// The sheets players have shared in a game, for its Sheets Block (docs/blocks/planner.md, "Sheets"). The same for everyone and kept on
// the way, so a busy Page never asks the database for it.
export async function GET(_req: Request, ctx: RouteContext<'/api/shared-sheets/[game]'>) {
  const { game } = await ctx.params;
  if (!/^[a-z0-9-]{1,64}$/.test(game)) return Response.json([], { status: 404 });
  return Response.json(await readSharedSheets(game), { headers: { 'cache-control': 'public, max-age=0, s-maxage=120, must-revalidate' } });
}
