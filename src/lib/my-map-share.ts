import 'server-only';
import { cache } from 'react';
import { connection } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getApp } from './app-data';
import { findGame } from './games-data';
import { keepsPins, readMap, shelvesOf, thingsByKey, type MapThing, type MyPin, type SharedAnswer } from './my-map';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';

// A shared map (docs/blocks/world.md, "My map"), read for its page. Asked of the database at every visit, never kept: once its maker
// makes it private, the link stops working at once. public.shared_map answers nothing for a private one, and never the labels or notes.

export interface SharedMap { id: string; maker: string; base: string | null; pins: MyPin[]; things: MapThing[] }
/** The made-up map the build uses for the page's shell: never a real one. */
export const NO_MAP = '00000000-0000-0000-0000-000000000000';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Once per visit, for the page and its title. */
export const getSharedMap = cache(async (gameId: string, id: string): Promise<SharedMap | null> => {
  if (!supabaseConfigured || !UUID.test(id) || id === NO_MAP) return null;
  const [game, pages] = await Promise.all([findGame(gameId), getApp(gameId)]);
  if (!keepsPins(game, pages)) return null;
  await connection();
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('shared_map', { p_map: id });
  if (error) { console.error(`shared_map: ${error.message}`); return null; }
  const got = data as SharedAnswer | null;
  if (!got || got.game !== gameId) return null;
  const { pins } = readMap({ pins: got.pins });
  const all = thingsByKey(gameId, shelvesOf(pages));
  // Something no longer in the app isn't shown to others.
  const known = pins.filter((p) => all.has(p.thing));
  return { id: got.id, maker: got.maker, base: got.base, pins: known, things: [...new Set(known.map((p) => p.thing))].map((k) => all.get(k)!) };
});
