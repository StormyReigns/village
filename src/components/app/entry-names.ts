'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { Page } from '@/data/pages';
import { entryLinks } from '@/data/pages/links';
import type { TextName } from '@/lib/text-names';

// The names a Page's words link to. Its own entries' are there at once; the rest of the game's come a moment later (/api/names), asked for
// once and kept while the site is open. Without them those names are plain words, so a fetch that fails says nothing and the next Page asks.

interface Kept { names: TextName[] | null; at: number; /** They came, or couldn't: nothing more is on its way. */ settled: boolean }
const kept = new Map<string, Kept>();
const listeners = new Set<() => void>();
const AGAIN_MS = 10 * 60_000;
/** The made-up Pages under /lab: no game, so no names but their own. */
const SAMPLE = 'lab';

function load(gameId: string) {
  const had = kept.get(gameId);
  if (had && Date.now() - had.at < AGAIN_MS) return;
  const set = (now: Kept) => { kept.set(gameId, now); listeners.forEach((l) => l()); };
  set({ names: had?.names ?? null, at: Date.now(), settled: Boolean(had?.names) });
  fetch(`/api/names/${encodeURIComponent(gameId)}`)
    .then((r) => { if (!r.ok) throw new Error(`/api/names answered ${r.status}`); return r.json(); })
    .then((names: TextName[]) => set({ names, at: Date.now(), settled: true }))
    .catch((err) => { console.warn('Names:', err); set({ names: had?.names ?? null, at: 0, settled: true }); });
}

const listen = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function useGameNames(gameId: string, page: Page): { names: TextName[]; settled: boolean } {
  const all = useSyncExternalStore(listen, () => kept.get(gameId)?.names ?? null, () => null);
  const settled = useSyncExternalStore(listen, () => kept.get(gameId)?.settled ?? false, () => false);
  useEffect(() => { if (gameId !== SAMPLE) load(gameId); }, [gameId]);
  const own = useMemo(() => entryLinks(gameId, [page]), [gameId, page]);
  return { names: all ?? own, settled: settled || gameId === SAMPLE };
}
