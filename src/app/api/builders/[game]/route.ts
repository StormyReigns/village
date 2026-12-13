import { gameCredits } from '@/lib/credits-data';

// Who built a game and each of its Blocks, for the "Built by" lines in the game app (docs/rewards.md). Public facts
// only, cached with the app.
export async function GET(_req: Request, ctx: RouteContext<'/api/builders/[game]'>) {
  const { game } = await ctx.params;
  if (!/^[a-z0-9-]{1,64}$/.test(game)) return Response.json({ error: 'Not found' }, { status: 404 });
  return Response.json(await gameCredits(game), { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' } });
}
