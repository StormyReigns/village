import { useSyncExternalStore } from 'react';
import type { Page } from '@/data/pages';

// What the Home button's search looks through: this game's entries, light (/api/find), asked for once as the search is first
// pulled up and kept for as long as the app is open.

type Finds = Page[] | 'loading' | 'failed';
const kept = new Map<string, { finds: Finds; at: number }>();
const listeners = new Set<() => void>();
/** Older than this, it's asked for again the next time it's needed (what's here stays until the new one comes). */
const FRESH_MS = 10 * 60_000;

export function loadFinds(gameId: string) {
  const had = kept.get(gameId);
  if (had && had.finds !== 'failed' && Date.now() - had.at < FRESH_MS) return;
  const old = Array.isArray(had?.finds) ? had.finds : null;
  const set = (finds: Finds) => { kept.set(gameId, { finds, at: Date.now() }); listeners.forEach((l) => l()); };
  set(old ?? 'loading');
  fetch(`/api/find/${encodeURIComponent(gameId)}`)
    .then((r) => { if (!r.ok) throw new Error(`/api/find answered ${r.status}`); return r.json(); })
    .then((body: { pages: Page[] }) => set(body.pages))
    .catch((err) => { console.warn('Search:', err); set(old ?? 'failed'); });
}

export function useFinds(gameId: string): Finds {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => kept.get(gameId)?.finds ?? 'loading', () => 'loading');
}
