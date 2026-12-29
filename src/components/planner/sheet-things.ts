'use client';

import { useEffect, useState } from 'react';
import { rankNames } from '@/lib/search';
import { browserClient } from '@/lib/supabase/browser';
import type { GameThing } from '@/lib/thing-search';

// Your own shared sheets in a chat's "#" list (docs/chat.md, "Step 8"), by name, or all of them for "#sheet"; this game's first. A
// private one isn't there, since nobody else could open it. Asked once in a while, and only once a couple of letters are typed.

interface Mine { id: string; game_id: string; title: string }
const KEEP_MS = 60_000;
let had: { who: string; at: number; sheets: Promise<Mine[]> } | null = null;
function mine(who: string) {
  if (had && had.who === who && Date.now() - had.at < KEEP_MS) return had.sheets;
  const sheets = (async () => {
    const { data } = await browserClient()!.from('player_sheets').select('id, game_id, title').eq('shared', true).is('hidden_at', null);
    return (data ?? []) as Mine[];
  })();
  had = { who, at: Date.now(), sheets };
  sheets.catch(() => { had = null; });
  return sheets;
}

/** `query`: what's typed after "#", or null. `me`: signed in as. */
export function useSheetThings(query: string | null, me: string | undefined, game: string): GameThing[] {
  const q = query?.trim().toLowerCase() ?? '', asks = Boolean(me) && q.length > 1;
  const [sheets, setSheets] = useState<Mine[]>([]);
  useEffect(() => {
    if (!asks || !me) return;
    let live = true;
    mine(me).then((s) => { if (live) setSheets(s); }, () => {});
    return () => { live = false; };
  }, [asks, me]);
  if (!asks || !sheets.length) return [];
  const all = [...sheets].sort((a, b) => Number(b.game_id === game) - Number(a.game_id === game));
  return ('my sheets'.startsWith(q) || 'sheets'.startsWith(q) ? all : rankNames(all, q, (s) => s.title)).slice(0, 3)
    .map((s) => ({ key: `sheet:${s.id}`, name: s.title, tag: 'Sheet', symbol: 'ClipboardList', game: s.game_id }));
}
