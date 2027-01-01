'use server';

import { updateTag } from 'next/cache';
import { serverClient } from '@/lib/supabase/server';
import { appTag, GAMES_TAG, PICTURES_TAG } from '@/lib/cache-tags';
import { askPicturesOut, picturesOut } from '@/lib/pictures-out';
import { findGame, getGames } from '@/lib/games-data';
import { launchedSince } from '@/lib/launches';

/**
 * Refreshes a game's app right after a moderator publishes. Only moderators of that
 * game can trigger it; anyone else is ignored. What they published may also have launched a game, this one or another.
 */
export async function appChanged(gameId: string) {
  const db = await serverClient();
  if (!db) return;
  const { data: { user } } = await db.auth.getUser();
  if (!user) return;
  const { data: isMod } = await db.rpc('is_moderator', { g: gameId });
  if (!isMod) return;
  updateTag(appTag(gameId));
  await refreshLaunched(db);
}

/**
 * A game also launches without anyone pressing its card's button: when a voter's first change counts, or one is chosen as a moderator
 * (docs/staff.md, "Levels"), in whatever game they voted for. Asks only about games the kept list says are being built.
 */
async function refreshLaunched(db: NonNullable<Awaited<ReturnType<typeof serverClient>>>) {
  const kept = await getGames(), building = kept.filter((g) => g.status === 'building').map((g) => g.id);
  if (!building.length) return;
  const { data } = await db.from('games').select('id, status').in('id', building);
  const launched = launchedSince(kept, data ?? []);
  if (!launched.length) return;
  updateTag(GAMES_TAG);
  for (const id of launched) updateTag(appTag(id));
}

/** After someone is chosen as a moderator. Anyone can ask; like gameLaunchCheck it only refreshes when the database and the kept list disagree. */
export async function launchesCheck() {
  const db = await serverClient();
  if (db) await refreshLaunched(db);
}

/**
 * Refreshes the games list right after someone starts a game (docs/games.md, slice 2), so its Workshop and app
 * home know it at once. Only that game's moderators (its starter) can trigger it; anyone else is ignored.
 */
export async function gamesChanged(gameId: string) {
  const db = await serverClient();
  if (!db) return;
  const { data: { user } } = await db.auth.getUser();
  if (!user) return;
  const { data: isMod } = await db.rpc('is_moderator', { g: gameId });
  if (isMod) { updateTag(GAMES_TAG); updateTag(appTag(gameId)); }
}

/**
 * After a vote, a moderator's "Launch now", or a game taken down or put back (docs/games.md, slice 3; docs/staff.md): if where the game
 * stands has changed, refresh the games list so the front page shows it (or stops showing it). Anyone can ask; it
 * only refreshes when the database and the cached list disagree (launch audit, 2026-12-20, finding 11: it used to
 * refresh for any launched or unknown game, so a loop of calls could keep the site rebuilding).
 */
export async function gameLaunchCheck(gameId: string) {
  const db = await serverClient();
  if (!db || !/^[a-z0-9-]{2,48}$/.test(gameId)) return;
  const [{ data, error }, cached] = await Promise.all([
    db.from('games').select('status').eq('id', gameId).maybeSingle(),
    findGame(gameId),
  ]);
  if (error) return;
  const now = !data || data.status === 'archived' ? 'gone' : data.status === 'draft' ? 'building' : 'launched';
  const before = !cached ? 'gone' : cached.status === 'building' ? 'building' : 'launched';
  if (now !== before) { updateTag(GAMES_TAG); updateTag(appTag(gameId)); }
}

/**
 * After a concern blurred a picture, or staff decided on one (docs/staff.md, "Concerns"): everyone's next look has it. Anyone can
 * ask, signed out too (the full form); like gameLaunchCheck it only refreshes when the database and the kept list disagree.
 */
export async function picturesChanged() {
  const [now, had] = await Promise.all([askPicturesOut(), picturesOut()]);
  const say = (l: [string, string][]) => l.map((x) => x.join(' ')).sort().join('\n');
  if (now && say(now) !== say(had)) updateTag(PICTURES_TAG);
}

/**
 * Every Page of a game's app, for the fix sheet over the app (src/components/app/FixSheet.tsx): its form suggests
 * names from other Pages and sends link fixes with a rename. Read from the same cache as the app itself.
 */
export async function appPagesForFix(gameId: string) {
  const { getApp } = await import('@/lib/app-data');
  return (await getApp(gameId)).map((p) => ({ ...p, blocks: p.blocks.filter((b) => b.type !== 'tierlist') })).filter((p) => p.blocks.length);
}
