'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { Route } from '@/data/content/types';

export interface PlayerPrefs {
  route: Route | 'all';
  spoilers: boolean;
}
const DEFAULTS: PlayerPrefs = { route: 'all', spoilers: false };

// The saved choice is read straight from the device whenever a screen draws, except while the
// server's HTML is being taken over (it can't know it, so screens wait one moment, as before). A
// jump from one Page to another draws with it at once: before, every jump drew a placeholder first
// and then the Block, which pushed everything under it down the screen. Every screen that uses
// it follows a change at once, here and in other tabs.
const CHANGED = 'village:prefs';
const memory = new Map<string, string>(); // when the device won't store it
function read(key: string): string | null {
  try { return localStorage.getItem(key) ?? memory.get(key) ?? null; } catch { return memory.get(key) ?? null; }
}
function listen(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGED, onChange);
  return () => { window.removeEventListener('storage', onChange); window.removeEventListener(CHANGED, onChange); };
}
const noChanges = () => () => {};

/** Whether the player has spoilers showing in a game, read once (usePlayerPrefs follows it). */
export function spoilersOn(gameId: string): boolean {
  try { return Boolean(JSON.parse(read(`village:${gameId}:prefs`) ?? 'null')?.spoilers); } catch { return false; }
}

/** The player's route and spoiler choice for one game, remembered on this device. */
export function usePlayerPrefs(gameId: string) {
  const key = `village:${gameId}:prefs`;
  const saved = useSyncExternalStore(listen, () => read(key), () => null);
  // False only while the server's HTML is on screen, so screens can wait instead of flashing "All".
  const ready = useSyncExternalStore(noChanges, () => true, () => false);
  const prefs = useMemo<PlayerPrefs>(() => {
    try { return saved ? { ...DEFAULTS, ...JSON.parse(saved) } : DEFAULTS; } catch { return DEFAULTS; }
  }, [saved]);

  const update = useCallback((patch: Partial<PlayerPrefs>) => {
    let now = DEFAULTS;
    try { now = { ...DEFAULTS, ...JSON.parse(read(key) ?? 'null') }; } catch { /* keep the defaults */ }
    const next = JSON.stringify({ ...now, ...patch });
    memory.set(key, next);
    try { localStorage.setItem(key, next); } catch { /* remembered until the page closes */ }
    window.dispatchEvent(new Event(CHANGED));
  }, [key]);

  return [prefs, update, ready] as const;
}
