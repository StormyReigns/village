import { getShareInfo } from '@/lib/share-card';
import { blockCredits, entryCredits } from '@/lib/credits-data';
import { builtByWords } from '@/lib/credits';
import { shortDate } from '@/lib/share-version';

// The footer of a "Copy as image" picture (docs/blocks/discord.md): the game, who built it and when
// it last changed, the same as its share card says. Public facts only; kept a few minutes.
export async function GET(_req: Request, ctx: RouteContext<'/api/share-footer/[game]/[page]/[item]'>) {
  const { game, page, item } = await ctx.params;
  try {
    const info = await getShareInfo(game, page, item);
    if (!info) return Response.json({ error: 'Not found' }, { status: 404 });
    const cards = info.entry ? [] : info.shown.flatMap((e) => (e.ref ? [e.ref.card] : []));
    const credits = info.entry ? await entryCredits(game, info.entry.ref?.card) : await blockCredits(game, cards);
    return Response.json(
      { game: info.game.shortTitle, builtBy: builtByWords(credits) || null, updated: info.updatedAt ? shortDate(info.updatedAt, true) : null },
      { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' } },
    );
  } catch (err) {
    console.warn(`[share footer] ${game}/${page}/${item}: ${err instanceof Error ? err.message : err}`);
    return Response.json({ error: 'Couldn’t read it' }, { status: 500 });
  }
}
