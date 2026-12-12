import type { NextRequest } from 'next/server';
import { getShareInfo } from '@/lib/share-card';
import { embedFor } from '@/lib/share-embed';
import { embedProblems } from '@/lib/discord-embed';

// Discord's component embed for a Block or entry (docs/blocks/discord.md), linked from the page's
// <head> as <link rel="discord:component-embed">. JSON only; Discord falls back to the Open Graph
// tags if this is missing or wrong. Kept a year for the current version (?v=), five minutes otherwise.

export async function GET(req: NextRequest, ctx: RouteContext<'/og/[game]/[page]/[item]/embed'>) {
  const { game, page, item } = await ctx.params;
  const v = req.nextUrl.searchParams.get('v');
  try {
    const info = await getShareInfo(game, page, item);
    if (!info) return Response.json({ error: 'Not found' }, { status: 404 });
    const embed = embedFor(info, item, req.nextUrl.origin);
    const problems = embedProblems(embed);
    if (problems.length) {
      // Better no embed (Discord shows the Open Graph preview) than one Discord rejects.
      console.warn(`[discord embed] ${game}/${page}/${item}: ${problems.join('; ')}`);
      return Response.json({ error: 'No embed' }, { status: 500 });
    }
    return Response.json(embed, { headers: { 'Cache-Control': v === info.version ? 'public, max-age=31536000, s-maxage=31536000, immutable' : 'public, max-age=300, s-maxage=300' } });
  } catch (err) {
    console.warn(`[discord embed] ${game}/${page}/${item}: ${err instanceof Error ? err.message : err}`);
    return Response.json({ error: 'No embed' }, { status: 500 });
  }
}
