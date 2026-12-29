'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { useGame } from '@/components/GamesProvider';
import { isSkin, skinKey, type Skin } from '@/lib/skins';

// This device's skin for a game (docs/skins.md): its own pick, else the game's default (Game settings). Every screen asking for it hears a change at once (the switch
// and the game's screens), and so do other tabs.

const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener('storage', fn);
  return () => { listeners.delete(fn); window.removeEventListener('storage', fn); };
}

function read(gameId: string, def: Skin): Skin {
  try {
    const v = JSON.parse(localStorage.getItem(skinKey(gameId)) ?? 'null');
    return isSkin(v) ? v : def;
  } catch { return def; }
}

export function useSkin(gameId: string) {
  const def = useGame(gameId)?.defaultSkin ?? 'clean';
  // The server (and the first draw in the browser) says the game's default; the page's own script has already put the real
  // pick on the screen by then (GameShade), so nothing flashes.
  const skin = useSyncExternalStore(subscribe, () => read(gameId, def), () => def);
  const setSkin = useCallback((next: Skin) => {
    try { localStorage.setItem(skinKey(gameId), JSON.stringify(next)); } catch { /* storage unavailable: the look stays as it is */ }
    listeners.forEach((fn) => fn());
  }, [gameId]);
  return [skin, setSkin] as const;
}
