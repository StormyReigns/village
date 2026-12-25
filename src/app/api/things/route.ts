import type { NextRequest } from 'next/server';
import { listed } from '@/data/games';
import { getApp } from '@/lib/app-data';
import { getGames } from '@/lib/games-data';
import { SEARCH, type FoundThing } from '@/lib/chat-search';
import { blockHref, entryHref } from '@/lib/chat-target';
import { blockThing, entryThing, findThings, PICK_ROWS, thingsOn, type GameThing } from '@/lib/thing-search';
import { entryThread } from '@/lib/threads';

// What "#" finds in a chat's box (docs/chat.md, "Step 8"): Blocks and entries whose name fits `q`, in the game you're in
// (`game`) and in every other listed one. Read from the apps' own cached Pages, so typing never asks the database.
// Spoilers are left out, except in the games named in `spoilers` (where the player has them showing).
//
// `full=1` is the search sheet's (docs/forums.md, "Search"): entries and Blocks each as a list of its own, with their address
// and the Page they're on; `only` keeps to one game.
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const q = (p.get('q') ?? '').slice(0, 60), here = p.get('game') ?? '', open = new Set((p.get('spoilers') ?? '').split(','));
  const all = await getGames(), shown = new Set(listed(all).map((g) => g.id));
  const games = all.filter((g) => shown.has(g.id) || g.id === here);
  const answer = (body: unknown) => Response.json(body, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60' } });
  if (p.get('full') === '1') {
    const only = p.get('only') ?? '', entries: FoundThing[] = [], blocks: FoundThing[] = [];
    await Promise.all(games.filter((g) => !only || g.id === only).map(async ({ id: game }) => {
      for (const page of await getApp(game).catch(() => [])) for (const b of page.blocks) {
        blocks.push({ ...blockThing(b, page.tint), game, on: [page.title], href: blockHref(game, { page: page.id, block: b.id }) });
        for (const e of b.entries) if (!e.header) entries.push({ ...entryThing(b, page.tint, e, entryThread(b.id, e)), game, on: [page.title, b.title], href: entryHref(game, { page: page.id, block: b.id, slug: e.id, type: b.type }) });
      }
    }));
    const best = (list: FoundThing[]) => { const found = findThings(list, q, (t) => open.has(t.game)); return [...found.filter((t) => t.game === here), ...found.filter((t) => t.game !== here)].slice(0, SEARCH.things); };
    return answer({ entries: best(entries), blocks: best(blocks) });
  }
  const things: GameThing[] = (await Promise.all(games.map(async ({ id }) =>
    (await getApp(id).catch(() => [])).flatMap((page) => thingsOn(page.tint, page.blocks)).map((t) => ({ ...t, game: id }))))).flat();
  const find = (mine: boolean) => findThings(things.filter((t) => (t.game === here) === mine), q, (t) => open.has(t.game)).slice(0, PICK_ROWS);
  return answer([...find(true), ...find(false)]);
}
