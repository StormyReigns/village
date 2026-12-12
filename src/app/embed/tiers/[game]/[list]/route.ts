import type { NextRequest } from 'next/server';
import { serveEmbed, tierListEmbed } from '@/lib/share-more';

// Discord's embed for a player's shared tier list (docs/blocks/discord.md), linked from its page's head.
export async function GET(req: NextRequest, ctx: RouteContext<'/embed/tiers/[game]/[list]'>) {
  const { game, list } = await ctx.params;
  return serveEmbed(`tier list ${game}/${list}`, () => tierListEmbed(game, list, req.nextUrl.origin));
}
