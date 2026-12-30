import 'server-only';
import { cacheLife } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import type { SharedHead } from './player-sheets';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';

// The sheets players have shared in a game (docs/blocks/planner.md, "Sheets"; public.shared_sheets, 20270116000000_sheet_numbers.sql):
// the same few for everyone, so it's read once for all of them and kept a few minutes (docs/database-use.md). One made private since may
// stay listed that long; its link says it isn't shared. Before the SQL is run, and whenever the read fails, there are none.
export async function readSharedSheets(gameId: string): Promise<SharedHead[]> {
  'use cache: remote';
  cacheLife('minutes');
  if (!supabaseConfigured) return [];
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('shared_sheets', { g: gameId });
  if (error || !Array.isArray(data)) return [];
  return (data as SharedHead[]).filter((h) => typeof h?.id === 'string' && typeof h.title === 'string').slice(0, 6)
    .map((h) => ({ id: h.id, block: String(h.block ?? ''), title: h.title, rows: Number(h.rows) || 0, maker: String(h.maker ?? 'a villager') }));
}
