'use client';

import { useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import type { GameThing } from '@/lib/thing-search';

// Your own maps in a chat's "#" list (docs/chat.md, "Step 8"): "#my map" offers the ones you've shared, this game's first. A private
// one isn't there, since nobody else could open it. Asked only once those words are being typed.

const NAME = 'My map', KEEP_MS = 30_000;
let had: { who: string; at: number; maps: Promise<{ id: string; game_id: string }[]> } | null = null;
function mine(who: string) {
  if (had && had.who === who && Date.now() - had.at < KEEP_MS) return had.maps;
  const maps = (async () => {
    const { data } = await browserClient()!.from('player_maps').select('id, game_id').eq('shared', true);
    return (data ?? []) as { id: string; game_id: string }[];
  })();
  had = { who, at: Date.now(), maps };
  maps.catch(() => { had = null; });
  return maps;
}

/** `query`: what's typed after "#", or null. `me`: signed in as. */
export function useMyMapThings(query: string | null, me: string | undefined, game: string): GameThing[] {
  const q = query?.trim().toLowerCase() ?? '';
  const asks = Boolean(me) && q.length > 1 && ['my map', 'map'].some((w) => w.startsWith(q));
  const [maps, setMaps] = useState<{ id: string; game_id: string }[]>([]);
  useEffect(() => {
    if (!asks || !me) return;
    let live = true;
    mine(me).then((m) => { if (live) setMaps(m); }, () => {});
    return () => { live = false; };
  }, [asks, me]);
  if (!asks) return [];
  return [...maps].sort((a, b) => Number(b.game_id === game) - Number(a.game_id === game))
    .map((m) => ({ key: `map:${m.id}`, name: NAME, tag: 'Map', symbol: 'MapPin', game: m.game_id }));
}
