import GameImage from '@/app/g/[game]/(app)/opengraph-image';
import PageImage from '@/app/g/[game]/(app)/[page]/opengraph-image';
import { findGame } from '@/lib/games-data';
import { chatPreviewOf } from '@/lib/chat-preview';
import { mapTitle, pinCount } from '@/lib/my-map';
import { getSharedMap } from '@/lib/my-map-share';
import { CACHE, villageCard, type CardContent } from '@/lib/og-card';
import { GAME_CARDS, SITE_CARDS, USERNAME, profileCard, type GameCard, type SiteCard } from '@/lib/page-cards';
import { rowCount } from '@/lib/player-sheets';
import { getSharedSheet } from '@/lib/sheet-share';

// The picture for a pasted link to a page with none of its own (Build 74): the forums, a chat, the Builders pages, someone's sheet or map,
// a profile. The same Village card as every other. What's on it is looked up by the address, never written in it.
//   /og/page-card/forums            /og/page-card/chat/<message>            /og/page-card/u/<username>
//   /og/page-card/g/<game>/forum    /og/page-card/g/<game>/sheet/<id>       /og/page-card/g/<game>/map/<id>
//   /og/page-card/g/<game>/app      /og/page-card/g/<game>/page/<page>    the files' own pictures, for a game or Page newer than the site's build

/** A chat's words can be changed or removed, and a sheet made private: those are kept for minutes, or not at all. */
const BRIEF = 'public, max-age=300, s-maxage=300', NEVER = 'private, no-store';

async function find([kind, a, b, c]: string[]): Promise<{ card: CardContent; keep: string } | null> {
  if (kind === 'chat') {
    const chat = /^\d{1,15}$/.test(a ?? '') ? await chatPreviewOf(Number(a)) : null;
    return chat && { card: { tint: chat.tint, kicker: chat.where, title: chat.title, line: chat.line }, keep: BRIEF };
  }
  if (kind === 'u') return USERNAME.test(a ?? '') ? { card: { kicker: 'Village · Builder', ...profileCard(a) }, keep: CACHE } : null;
  if (kind === 'g') {
    const game = await findGame(a);
    if (!game) return null;
    const base = { shade: game.shade, kicker: game.shortTitle, tint: game.hue };
    if (b === 'sheet') {
      const s = await getSharedSheet(game.id, c ?? '');
      return s && { card: { ...base, tint: s.src.tint, title: s.sheet.title, line: `${s.maker}’s sheet of ${s.src.title}: ${rowCount(s.sheet.rows.length)}.` }, keep: NEVER };
    }
    if (b === 'map') {
      const m = await getSharedMap(game.id, c ?? '');
      return m && { card: { ...base, title: mapTitle(m.maker), line: `${pinCount(m.pins.length)} on their own map of ${game.shortTitle}.` }, keep: NEVER };
    }
    return Object.hasOwn(GAME_CARDS, b ?? '') ? { card: { ...base, ...GAME_CARDS[b as GameCard](game) }, keep: CACHE } : null;
  }
  return Object.hasOwn(SITE_CARDS, kind) ? { card: { kicker: 'Village', ...SITE_CARDS[kind as SiteCard] }, keep: CACHE } : null;
}

export async function GET(_req: Request, ctx: { params: Promise<{ what: string[] }> }) {
  const { what } = await ctx.params, [kind, game, b, page = ''] = what;
  if (kind === 'g' && (b === 'app' || b === 'page')) {
    const res = await (b === 'app' ? GameImage({ params: Promise.resolve({ game }) }) : PageImage({ params: Promise.resolve({ game, page }) }));
    return new Response(await res.arrayBuffer(), { headers: { 'Content-Type': 'image/png', 'Cache-Control': BRIEF } });
  }
  const found = await find(what).catch((e) => { console.warn(`[page card] ${e instanceof Error ? e.message : e}`); return null; });
  const res = await villageCard(found?.card ?? { tint: 'leaf', kicker: 'Village', title: 'Companion apps, built by players' });
  return new Response(await res.arrayBuffer(), { headers: { 'Content-Type': 'image/png', 'Cache-Control': found?.keep ?? BRIEF } });
}
