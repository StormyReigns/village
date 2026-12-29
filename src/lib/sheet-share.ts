import 'server-only';
import { cache } from 'react';
import { connection } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { symbolFor } from '@/components/app/symbols';
import { getApp } from './app-data';
import { findSource, onlyRows, readSheet, type SharedAnswer, type Sheet, type SheetSource } from './player-sheets';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';

// A shared sheet (docs/blocks/planner.md, "Sheets"), read for its page. Asked of the database at every visit, never kept: once its maker
// makes it private, the link stops working at once. What each entry says is the app's own, as it is now.

export interface SharedSheetData { id: string; maker: string; sheet: Sheet; src: SheetSource }
/** The made-up sheet the build uses for the page's shell: never a real one. */
export const NO_SHEET = '00000000-0000-0000-0000-000000000000';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Once per visit, for the page and its title. */
export const getSharedSheet = cache(async (gameId: string, id: string): Promise<SharedSheetData | null> => {
  if (!supabaseConfigured || !UUID.test(id) || id === NO_SHEET) return null;
  const pages = await getApp(gameId);
  await connection();
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('shared_sheet', { p_id: id });
  if (error) { console.error(`shared_sheet: ${error.message}`); return null; }
  const got = data as SharedAnswer | null;
  const src = got && got.game === gameId ? findSource(pages, got.block, symbolFor) : null;
  if (!got || !src) return null;
  const sheet = readSheet(got.title, got.sheet);
  const here = onlyRows(src, new Set(sheet.rows.map((r) => r.card)));
  // Something no longer in the app isn't counted or shown to others.
  return { id: got.id, maker: got.maker, src: here, sheet: { ...sheet, rows: sheet.rows.filter((r) => here.rows.some((x) => x.c === r.card)) } };
});
