'use client';

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { preload } from 'react-dom';
import type { Page } from '@/data/pages';
import { entriesPath, withEntries, type GameEntries, type GameOutline } from '@/lib/whole-game';

// The browser's half of src/lib/whole-game.ts: gets a game's entries once, for every page that needs them, and keeps them while the
// site is open. A newer version is fetched behind the ones at hand, which stay on screen till it comes.

interface Kept { entries: GameEntries | null; version: string | null; asking: string | null; failed: boolean }
const NOTHING: Kept = { entries: null, version: null, asking: null, failed: false };
const kept = new Map<string, Kept>();
const listeners = new Set<() => void>();
const keptOf = (gameId: string) => kept.get(gameId) ?? NOTHING;
function set(gameId: string, now: Partial<Kept>) {
  kept.set(gameId, { ...keptOf(gameId), ...now });
  listeners.forEach((l) => l());
}

async function read(path: string): Promise<GameEntries> {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path} answered ${r.status}`);
  return r.json();
}

function ask(gameId: string, version: string) {
  const had = keptOf(gameId);
  if (had.version === version || had.asking === version) return;
  set(gameId, { asking: version, failed: false });
  const path = entriesPath(gameId, version), mine = () => keptOf(gameId).asking === version;
  // Once more if it fails, as every read does.
  read(path).catch(() => read(path))
    .then((entries) => { if (mine()) set(gameId, { entries, version, asking: null }); })
    .catch((err) => { console.warn('The game’s entries:', err); if (mine()) set(gameId, { asking: null, failed: true }); });
}

const listen = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export interface WholeGame {
  /** Every Page with its entries once they're here; till then (and if they can't be had) without them. */
  pages: Page[];
  state: 'loading' | 'ready' | 'failed';
  again: () => void;
}

export function useWholeGame(gameId: string, { pages: outline, version }: GameOutline): WholeGame {
  // Asked for by the page itself, before its scripts run: they're here by the time it starts, so a list doesn't fill in steps.
  if (version && !kept.has(gameId)) preload(entriesPath(gameId, version), { as: 'fetch', crossOrigin: 'anonymous' });
  const { entries, failed } = useSyncExternalStore(listen, () => keptOf(gameId), () => NOTHING);
  useEffect(() => { if (version) ask(gameId, version); }, [gameId, version]);
  const pages = useMemo(() => (entries && version ? withEntries(outline, entries) : outline), [outline, entries, version]);
  const again = useCallback(() => { if (version) ask(gameId, version); }, [gameId, version]);
  return { pages, state: !version || entries ? 'ready' : failed ? 'failed' : 'loading', again };
}
