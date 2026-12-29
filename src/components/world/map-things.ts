'use client';

import { useEffect, useSyncExternalStore } from 'react';
import type { Shelf } from '@/lib/my-map';

// What this game's pins can be (/api/map-things), asked for once while the app is open, as the Page with the map shows (My map), or once
// a player has a pin there or is adding one (their pins over the community's map).

type Shelves = Shelf[] | 'loading' | 'failed';
const kept = new Map<string, { shelves: Shelves; at: number }>();
const listeners = new Set<() => void>();
/** Older than this, it's asked for again the next time it's needed (what's here stays until the new one comes). */
const FRESH_MS = 10 * 60_000;

export function loadShelves(gameId: string) {
  const had = kept.get(gameId);
  if (had && had.shelves !== 'failed' && Date.now() - had.at < FRESH_MS) return;
  const old = Array.isArray(had?.shelves) ? had.shelves : null;
  const set = (shelves: Shelves) => { kept.set(gameId, { shelves, at: Date.now() }); listeners.forEach((l) => l()); };
  set(old ?? 'loading');
  fetch(`/api/map-things/${encodeURIComponent(gameId)}`)
    .then((r) => { if (!r.ok) throw new Error(`/api/map-things answered ${r.status}`); return r.json(); })
    .then((body: { shelves: Shelf[] }) => set(body.shelves))
    .catch((err) => { console.warn('My map:', err); set(old ?? 'failed'); });
}

/** `wanted`: false until there's something to name or pick. */
export function useShelves(gameId: string, wanted = true): Shelves {
  useEffect(() => { if (wanted) loadShelves(gameId); }, [gameId, wanted]);
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => kept.get(gameId)?.shelves ?? 'loading', () => 'loading');
}
