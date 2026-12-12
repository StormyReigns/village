import type { NextRequest } from 'next/server';
import { findGame } from '@/lib/games-data';
import { getApp } from '@/lib/app-data';
import { getShareInfo, titleFromSlug } from '@/lib/share-card';
import { fallbackCard, shareCard } from '@/lib/og-share';

// The share card picture for a Block or entry: /og/fortunes-weave/units/unit-tiers?v=abc1234. The
// page's og:image points here with the content version on the end (src/lib/share-version.ts), so
// a card for the current version never changes and can be kept for a year; anything else is kept
// for five minutes. Every link gets a real card: a Block or game that can't be found, an error or
// a slow database all fall back to a plain card with the name, and log a warning.

const KEEP = 'public, max-age=31536000, s-maxage=31536000, immutable';
const SHORT = 'public, max-age=300, s-maxage=300';
/** Discord allows 10 seconds for the page and its pictures together; the card gets 6 at most. */
const DEADLINE = 6000;

export async function GET(req: NextRequest, ctx: RouteContext<'/og/[game]/[page]/[item]'>) {
  const { game: gameId, page: pageId, item } = await ctx.params;
  const v = req.nextUrl.searchParams.get('v');
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const work = (async () => {
      const info = await getShareInfo(gameId, pageId, item);
      if (!info) return null;
      const res = await shareCard(info);
      // The body is made as it's read: read it here, so a broken card falls back instead of breaking.
      const body = await res.arrayBuffer();
      return { body, current: v === info.version };
    })();
    const done = await Promise.race([work, new Promise<'late'>((r) => { timer = setTimeout(() => r('late'), DEADLINE); })]);
    if (done === 'late') throw new Error(`took over ${DEADLINE / 1000} s`);
    if (done) {
      const ms = Date.now() - started;
      if (ms > 3000) console.warn(`[share card] ${gameId}/${pageId}/${item} took ${ms} ms`);
      return new Response(done.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': done.current ? KEEP : SHORT } });
    }
    console.warn(`[share card] ${gameId}/${pageId}/${item}: no such Block or entry; drew a plain card`);
  } catch (err) {
    console.warn(`[share card] ${gameId}/${pageId}/${item}: ${err instanceof Error ? err.message : err}; drew a plain card`);
    if (process.env.NODE_ENV === "development") return new Response(String(err instanceof Error ? err.stack : err), { status: 500 });
  } finally {
    clearTimeout(timer);
  }
  return plain(gameId, pageId, item);
}

/** A plain card with the best name we have: the Block's own if it can be read, else the link's words. */
async function plain(gameId: string, pageId: string, item: string) {
  const game = await findGame(gameId).catch(() => undefined);
  const page = game ? (await getApp(gameId).catch(() => [])).find((p) => p.id === pageId) : undefined;
  const res = await fallbackCard({
    tint: page?.tint, shade: game?.shade, kicker: game ? `${game.shortTitle}${page ? ` · ${page.title}` : ''}` : 'Village', title: titleFromSlug(item),
  });
  return new Response(await res.arrayBuffer(), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=60, s-maxage=60' } });
}
