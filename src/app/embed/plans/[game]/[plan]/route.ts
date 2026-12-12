import type { NextRequest } from 'next/server';
import { planEmbed, serveEmbed } from '@/lib/share-more';

// Discord's embed for a shared party plan (docs/blocks/discord.md), linked from its page's head.
export async function GET(req: NextRequest, ctx: RouteContext<'/embed/plans/[game]/[plan]'>) {
  const { game, plan } = await ctx.params;
  return serveEmbed(`party ${game}/${plan}`, () => planEmbed(game, plan, req.nextUrl.origin));
}
