import type { NextRequest } from 'next/server';
import { pageEmbed, serveEmbed } from '@/lib/share-more';

// Discord's embed for a shared Page (docs/blocks/discord.md), linked from the Page's head.
export async function GET(req: NextRequest, ctx: RouteContext<'/embed/page/[game]/[page]'>) {
  const { game, page } = await ctx.params;
  return serveEmbed(`page ${game}/${page}`, () => pageEmbed(game, page, req.nextUrl.origin));
}
