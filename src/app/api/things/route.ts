import type { NextRequest } from 'next/server';
import { listed } from '@/data/games';
import { getApp } from '@/lib/app-data';
import { getGames } from '@/lib/games-data';
import { findThings, PICK_ROWS, thingsOn, type GameThing } from '@/lib/thing-search';

// What "#" finds in a chat's box (docs/chat.md, "Step 8"): Blocks and entries whose name fits `q`, in the game you're in
// (`game`) and in every other listed one. Read from the apps' own cached Pages, so typing never asks the database.
// Spoilers are left out, except in the games named in `spoilers` (where the player has them showing).
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const q = (p.get('q') ?? '').slice(0, 60), here = p.get('game') ?? '', open = new Set((p.get('spoilers') ?? '').split(','));
  const all = await getGames(), shown = new Set(listed(all).map((g) => g.id));
  const games = all.filter((g) => shown.has(g.id) || g.id === here);
  const things: GameThing[] = (await Promise.all(games.map(async ({ id }) =>
    (await getApp(id).catch(() => [])).flatMap((page) => thingsOn(page.tint, page.blocks)).map((t) => ({ ...t, game: id }))))).flat();
  const find = (mine: boolean) => findThings(things.filter((t) => (t.game === here) === mine), q, (t) => open.has(t.game)).slice(0, PICK_ROWS);
  return Response.json([...find(true), ...find(false)], { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60' } });
}
